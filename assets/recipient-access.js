(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.KidsSyncRecipientAccess = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const invalid = () => Object.assign(new Error('Calendar access could not be confirmed.'), { code: 'INVALID_CONFIRMATION' });

  function ownerId(value) {
    if (typeof value !== 'string' || !uuid.test(value)) throw invalid();
    return value;
  }

  async function listBlocks(client, recipientId) {
    ownerId(recipientId);
    const { data, error } = await client.from('calendar_recipient_blocks')
      .select('recipient_id,owner_id,owner_email,created_at').eq('recipient_id', recipientId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    if (!Array.isArray(data)) throw invalid();
    const seen = new Set();
    for (const row of data) {
      if (row?.recipient_id !== recipientId || typeof row.owner_email !== 'string'
        || typeof row.created_at !== 'string' || !Number.isFinite(Date.parse(row.created_at))) throw invalid();
      ownerId(row.owner_id);
      if (seen.has(row.owner_id)) throw invalid();
      seen.add(row.owner_id);
    }
    return data.map(row => ({ ...row }));
  }

  async function setBlocked(client, id, blocked, actorId) {
    ownerId(id);
    ownerId(actorId);
    if (typeof blocked !== 'boolean') throw invalid();
    const { data, error } = await client.rpc(blocked ? 'block_calendar_owner' : 'unblock_calendar_owner', {
      calendar_owner_id: id, expected_actor_id: actorId
    });
    if (error) throw error;
    if (!data || data.ownerId !== id || data.blocked !== blocked) throw invalid();
    return { ownerId: id, blocked };
  }

  async function leave(client, id) {
    ownerId(id);
    const { error } = await client.rpc('respond_calendar_invitation', { invitation_id: id, next_status: 'declined' });
    if (error) throw error;
    return { invitationId: id, status: 'declined' };
  }

  return { listBlocks, setBlocked, leave };
});
