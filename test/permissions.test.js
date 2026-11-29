import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OverwriteType,
  PermissionFlags,
  Permissions,
  PlatformClient,
  computePermissions,
  hasPermission,
  resolvePermission,
} from 'wumbly';

test('Permissions resolves names and reports missing flags', () => {
  const permissions = new Permissions('ManageChannels');

  assert.equal(permissions.bitfield, PermissionFlags.ManageChannels);
  assert.equal(permissions.has('ManageChannels'), true);
  assert.equal(permissions.has(PermissionFlags.Administrator), false);
  assert.deepEqual(permissions.missing('ManageChannels', 'SendMessages'), ['SendMessages']);
  assert.equal(
    resolvePermission(PermissionFlags.Administrator.toString()),
    PermissionFlags.Administrator,
  );
  assert.equal(hasPermission(permissions, PermissionFlags.ManageChannels), true);
});

test('computePermissions applies everyone, role and member overwrites', () => {
  const guild = {
    id: 'guild-1',
    ownerId: 'owner-1',
    roles: [
      { id: 'guild-1', permissions: PermissionFlags.ViewChannel.toString() },
      { id: 'role-1', permissions: PermissionFlags.ManageMessages.toString() },
    ],
  };
  const member = { id: 'user-1', roles: ['role-1'] };
  const channel = {
    id: 'channel-1',
    permission_overwrites: [
      { id: 'guild-1', type: OverwriteType.Role, allow: '0', deny: PermissionFlags.ViewChannel.toString() },
      {
        id: 'role-1',
        type: OverwriteType.Role,
        allow: PermissionFlags.SendMessages.toString(),
        deny: '0',
      },
    ],
  };

  const permissions = computePermissions(guild, member, channel);

  assert.equal(permissions.has(PermissionFlags.ManageMessages), true);
  assert.equal(permissions.has(PermissionFlags.SendMessages), true);
  assert.equal(permissions.has(PermissionFlags.ViewChannel), false);
});

test('owners and administrators bypass channel overwrites', () => {
  const guild = {
    id: 'guild-1',
    ownerId: 'owner-1',
    roles: [
      { id: 'guild-1', permissions: '0' },
      { id: 'admin-1', permissions: PermissionFlags.Administrator.toString() },
    ],
  };
  const channel = {
    id: 'channel-1',
    permission_overwrites: [
      {
        id: 'guild-1',
        type: OverwriteType.Role,
        allow: '0',
        deny: PermissionFlags.SendMessages.toString(),
      },
    ],
  };

  assert.equal(
    computePermissions(guild, { id: 'owner-1' }, channel).has(PermissionFlags.SendMessages),
    true,
  );
  assert.equal(
    computePermissions(guild, { id: 'user-2', roles: ['admin-1'] }, channel).has(
      PermissionFlags.SendMessages,
    ),
    true,
  );
});

test('channel overwrites edit and delete through REST', async () => {
  const client = new PlatformClient();

  client.handleDispatch('CHANNEL_CREATE', {
    id: 'channel-1',
    guild_id: 'guild-1',
    type: 0,
    permission_overwrites: [
      { id: 'guild-1', type: OverwriteType.Role, allow: '0', deny: '0' },
    ],
  });

  const channel = client.channels.get('channel-1');
  const requests = [];
  client.rest.put = async (path, body) => {
    requests.push(['PUT', path, body]);
  };
  client.rest.delete = async (path) => {
    requests.push(['DELETE', path]);
  };

  await channel.permissionOverwrites.edit('role-1', {
    type: OverwriteType.Role,
    allow: PermissionFlags.ViewChannel,
    deny: PermissionFlags.SendMessages,
  });

  assert.equal(requests[0][0], 'PUT');
  assert.equal(requests[0][1], '/channels/channel-1/permissions/role-1');
  assert.deepEqual(requests[0][2], {
    type: 0,
    allow: PermissionFlags.ViewChannel.toString(),
    deny: PermissionFlags.SendMessages.toString(),
  });
  assert.equal(channel.permissionOverwrites.has('role-1'), true);
  assert.equal(channel.permission_overwrites.length, 2);

  await channel.permissionOverwrites.delete('role-1');

  assert.equal(requests[1][0], 'DELETE');
  assert.equal(requests[1][1], '/channels/channel-1/permissions/role-1');
  assert.equal(channel.permissionOverwrites.has('role-1'), false);
});

test('guild create fills owner, members and bot member', async () => {
  const client = new PlatformClient();
  client.user = { id: 'bot-1' };

  const calls = [];
  client.rest.get = async (path) => {
    calls.push(path);
    return {
      id: 'guild-1',
      owner_id: 'owner-1',
      roles: [
        { id: 'guild-1', permissions: '0' },
        { id: 'admin-1', permissions: PermissionFlags.Administrator.toString() },
      ],
      channels: [],
    };
  };

  const guild = await new Promise((resolve) => {
    client.once('guildCreate', resolve);
    client.handleDispatch('GUILD_CREATE', {
      id: 'guild-1',
      name: 'Guild',
      roles: [{ id: 'guild-1', permissions: '0' }],
      members: [{ user: { id: 'bot-1' }, roles: ['admin-1'] }],
    });
  });

  assert.deepEqual(calls, ['/guilds/guild-1']);
  assert.equal(guild.ownerId, 'owner-1');
  assert.equal(guild.roles.length, 2);
  assert.ok(guild.members.me);
  assert.equal(guild.members.me.id, 'bot-1');
  assert.equal(guild.members.me.permissions.has(PermissionFlags.Administrator), true);
  assert.equal(guild.members.get('bot-1'), guild.members.me);
});

test('guild create skips the REST call when owner id is present', async () => {
  const client = new PlatformClient();
  const calls = [];
  client.rest.get = async (path) => {
    calls.push(path);
    return {};
  };

  const guild = await new Promise((resolve) => {
    client.once('guildCreate', resolve);
    client.handleDispatch('GUILD_CREATE', {
      id: 'guild-2',
      owner_id: 'owner-2',
      roles: [{ id: 'guild-2', permissions: '0' }],
    });
  });

  assert.deepEqual(calls, []);
  assert.equal(guild.ownerId, 'owner-2');
  assert.equal(guild.members.me, null);
});
