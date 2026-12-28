import { WA_SESSION_ID, WhatsAppSessionError, withWhatsAppSocket } from './_waClient.js';
import { verifyErpAdmin } from './_waAuth.js';

export const maxDuration = 60;

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const admin = await verifyErpAdmin(req);
  if (!admin) return res.status(401).json({ error: 'Unauthorized: Admin login required.' });

  try {
    const groups = await withWhatsAppSocket(
      async (sock, state) => {
        let myId: string | null = null;
        let myLid: string | null = null;

        if (state.creds?.me?.id) {
          myId = state.creds.me.id.split(':')[0].split('@')[0];
        } else if (sock.user?.id && sock.user.id.includes('@s.whatsapp.net')) {
          myId = sock.user.id.split(':')[0].split('@')[0];
        }

        if (state.creds?.me?.lid) {
          myLid = state.creds.me.lid.split(':')[0].split('@')[0];
        } else if (sock.user?.id && sock.user.id.includes('@lid')) {
          myLid = sock.user.id.split(':')[0].split('@')[0];
        }

        const groupsRaw = await sock.groupFetchAllParticipating();
        const groupsMap = (groupsRaw && typeof groupsRaw === 'object' ? groupsRaw : {}) as Record<string, any>;
        const list: any[] = [];

        // Fetch missing parent communities once outside the group loop
        const missingParents = new Set<string>();
        for (const grp of Object.values(groupsMap)) {
          if (grp?.linkedParent && !groupsMap[grp.linkedParent]) {
            missingParents.add(grp.linkedParent);
          }
        }
        if (missingParents.size > 0) {
          await Promise.all(
            Array.from(missingParents).map(async (pId) => {
              try {
                groupsMap[pId] = await sock.groupMetadata(pId);
              } catch {
                // ignore lookup failures
              }
            })
          );
        }

        for (const g of Object.values(groupsMap)) {
          let iAmAdmin = false;
          let meFoundInParticipants = false;

          const checkAdminAndFound = (participants: any[]): boolean => {
            if (!participants || (!myId && !myLid)) return false;

            const me = participants.find((p: any) => {
              const pid = p.id ? p.id.split('@')[0].split(':')[0] : null;
              const plid = p.lid ? p.lid.split('@')[0].split(':')[0] : null;
              return Boolean(
                (myId && pid === myId) ||
                (myLid && plid === myLid) ||
                (myId && plid === myId) ||
                (myLid && pid === myLid)
              );
            });

            if (me) {
              meFoundInParticipants = true;
              return Boolean(
                me.admin === 'admin' ||
                me.admin === 'superadmin' ||
                me.isSuperAdmin ||
                me.isAdmin ||
                me.admin === true ||
                me.admin === 1
              );
            }
            return false;
          };

          const checkOwner = (ownerId: string | undefined): boolean => {
            if (!ownerId) return false;
            const oid = ownerId.split('@')[0].split(':')[0];
            return Boolean((myId && oid === myId) || (myLid && oid === myLid));
          };

          if (myId || myLid) {
            iAmAdmin = checkAdminAndFound(g.participants);
          }

          if (!iAmAdmin && (myId || myLid)) {
            iAmAdmin = checkOwner(g.owner);
          }

          if (!iAmAdmin && g.linkedParent && (myId || myLid)) {
            const parent = groupsMap[g.linkedParent];
            if (parent) {
              iAmAdmin = checkAdminAndFound(parent.participants) || checkOwner(parent.owner);
            }
          }

          // Only treat as writable fallback if the group is NOT announce-only
          if (!iAmAdmin && !meFoundInParticipants && !g.announce) {
            iAmAdmin = true;
          }

          const isAnnounceOnly = !!g.announce;
          if (g.isCommunityAnnounce && !iAmAdmin) {
            iAmAdmin = checkOwner(g.owner);
          }

          const readOnly = isAnnounceOnly && !iAmAdmin;
          const isCommunity = !!g.isCommunity || !!g.linkedParent;
          const isCommunityAnnounce = !!g.isCommunityAnnounce;

          list.push({
            id: g.id,
            name: g.subject || 'Unnamed Group',
            participantsCount: g.participants?.length || 0,
            isCommunity: isCommunity || isCommunityAnnounce,
            isCommunityAnnounce,
            isParentCommunity: !!(g.isCommunity && !g.isCommunityAnnounce),
            linkedParent: g.linkedParent || null,
            iAmAdmin,
            readOnly: g.isCommunity && !g.isCommunityAnnounce ? true : readOnly,
            isAnnounceOnly,
          });
        }

        return list.sort((a, b) => a.name.localeCompare(b.name));
      },
      { sessionId: WA_SESSION_ID, timeoutMs: 25000 }
    );

    return res.status(200).json({ groups });
  } catch (error: any) {
    console.error('WhatsApp group fetch error:', error);
    const status = error instanceof WhatsAppSessionError ? error.status : 500;
    return res.status(status).json({
      error: error?.message || 'Failed to fetch WhatsApp groups.',
      code: error instanceof WhatsAppSessionError ? error.code : 'GROUPS_FAILED',
    });
  }
}
