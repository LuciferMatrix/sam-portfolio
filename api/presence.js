import fs from 'node:fs';
import path from 'node:path';

const DISCORD_USER_ID = process.env.DISCORD_USER_ID || '1370961679206318094';
const LANYARD_URL = `https://api.lanyard.rest/v1/users/${DISCORD_USER_ID}`;
const JAPI_URL = `https://japi.rest/discord/v1/user/${DISCORD_USER_ID}`;

function japiToLanyard(json) {
  const u = json?.data;
  if (!u?.id) return null;
  const hasPresence = Boolean(json?.presence && typeof json.presence === 'object' && json.presence.status);
  return {
    success: true,
    data: {
      discord_status: hasPresence ? json.presence.status : 'offline',
      presence_available: hasPresence,
      discord_user: {
        id: u.id,
        username: u.username,
        global_name: u.global_name ?? u.username,
        avatar: u.avatar ?? null,
        discriminator: u.discriminator ?? '0',
        public_flags: u.public_flags ?? 0,
        avatar_decoration_data: u.avatar_decoration_data ?? null,
        clan: u.clan ?? null,
        primary_guild: u.primary_guild ?? null,
      },
      activities: json?.presence && Array.isArray(json.presence.activities) ? json.presence.activities : [],
      spotify: null,
    },
  };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, s-maxage=15, stale-while-revalidate=30');

  // 1. Live presence via Lanyard (works once the user is in https://discord.gg/lanyard).
  try {
    const upstream = await fetch(LANYARD_URL, {
      signal: AbortSignal.timeout(3000),
      headers: { Accept: 'application/json' },
    });
    if (upstream.ok) {
      const data = await upstream.json();
      if (data?.success && data?.data?.discord_user) {
        return res.status(200).json(data);
      }
    }
  } catch {
    // Fall through to japi.rest profile lookup.
  }

  // 2. Public Discord profile via japi.rest.
  try {
    const japiRes = await fetch(JAPI_URL, {
      signal: AbortSignal.timeout(4000),
      headers: { Accept: 'application/json' },
    });
    if (japiRes.ok) {
      const converted = japiToLanyard(await japiRes.json());
      if (converted) {
        return res.status(200).json(converted);
      }
    }
  } catch {
    // Fall through to local snapshot.
  }

  // 3. Static snapshot fallback.
  try {
    const fallback = fs.readFileSync(path.join(process.cwd(), 'presence.json'), 'utf8');
    return res.status(200).send(fallback);
  } catch {
    return res.status(200).json({ success: false, data: null });
  }
}
