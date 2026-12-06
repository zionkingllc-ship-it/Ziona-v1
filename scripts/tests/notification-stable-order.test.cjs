const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { QueryClient, MutationObserver } = require('@tanstack/react-query');

const KEY = ['notifications', 50, undefined];

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  const invalidated = [];
  const originalInvalidate = client.invalidateQueries.bind(client);
  client.invalidateQueries = (filters) => {
    invalidated.push(filters && filters.queryKey);
    return originalInvalidate(filters);
  };

  const code = ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '../../hooks/useNotifications.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;

  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) => {
      if (name === '@tanstack/react-query') {
        return { useQueryClient: () => client, useMutation: (options) => new MutationObserver(client, options) };
      }
      if (name === 'expo-notifications') return { setBadgeCountAsync: async () => true };
      if (name.endsWith('/actions/notifications')) {
        return {
          getNotifications: async () => ({ items: [], hasMore: false, nextCursor: null }),
          getUnreadNotificationCount: async () => 0,
          markNotificationAsRead: async () => true,
          markAllNotificationsAsRead: async () => true,
          deleteNotification: async () => true,
        };
      }
      if (name.includes('__generated__')) return {};
      throw new Error(name);
    },
  });

  const items = [
    { id: 'one', isRead: false, createdAt: '2024-01-03T00:00:00Z' },
    { id: 'two', isRead: false, createdAt: '2024-01-02T00:00:00Z' },
    { id: 'three', isRead: false, createdAt: '2024-01-01T00:00:00Z' },
  ];
  client.setQueryData(KEY, { pages: [{ items, hasMore: false, nextCursor: null }], pageParams: [undefined] });

  return { client, invalidated, module };
}

function order(client) {
  return client.getQueryData(KEY).pages[0].items.map((item) => item.id);
}

test('viewing a notification marks it read without reordering the list', async () => {
  const { client, invalidated, module } = setup();
  const markAsRead = module.exports.useMarkNotificationAsRead();

  await markAsRead.mutate('two');

  assert.deepEqual(order(client), ['one', 'two', 'three'], 'order is unchanged');
  const items = client.getQueryData(KEY).pages[0].items;
  assert.equal(items[0].isRead, false);
  assert.equal(items[1].isRead, true);
  assert.equal(items[2].isRead, false);
  assert.equal(
    invalidated.some((key) => JSON.stringify(key) === JSON.stringify(['notifications'])),
    false,
    'the notifications list must not be invalidated (which would refetch unread-first)',
  );
  client.clear();
});

test('a failed read reverts the notification without reordering', async () => {
  const failing = setupWithFail();
  const markAsRead = failing.module.exports.useMarkNotificationAsRead();

  await assert.rejects(markAsRead.mutate('two'));

  assert.deepEqual(failing.order(), ['one', 'two', 'three']);
  assert.equal(failing.client.getQueryData(failing.key).pages[0].items[1].isRead, false, 'read state rolled back');
  failing.client.clear();
});

function setupWithFail() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  const key = ['notifications', 50, undefined];
  const code = ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '../../hooks/useNotifications.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) => {
      if (name === '@tanstack/react-query') {
        return { useQueryClient: () => client, useMutation: (options) => new MutationObserver(client, options) };
      }
      if (name === 'expo-notifications') return { setBadgeCountAsync: async () => true };
      if (name.endsWith('/actions/notifications')) {
        return {
          getNotifications: async () => ({ items: [], hasMore: false, nextCursor: null }),
          getUnreadNotificationCount: async () => 0,
          markNotificationAsRead: async () => { throw new Error('failed'); },
          markAllNotificationsAsRead: async () => true,
          deleteNotification: async () => true,
        };
      }
      if (name.includes('__generated__')) return {};
      throw new Error(name);
    },
  });
  const items = [
    { id: 'one', isRead: false, createdAt: '2024-01-03T00:00:00Z' },
    { id: 'two', isRead: false, createdAt: '2024-01-02T00:00:00Z' },
    { id: 'three', isRead: false, createdAt: '2024-01-01T00:00:00Z' },
  ];
  client.setQueryData(key, { pages: [{ items, hasMore: false, nextCursor: null }], pageParams: [undefined] });
  return { client, module, key, order: () => client.getQueryData(key).pages[0].items.map((item) => item.id) };
}

test('deleting a notification removes only it and keeps the rest in order', async () => {
  const { client, module } = setup();
  const deleteNotification = module.exports.useDeleteNotification();

  await deleteNotification.mutate('two');

  assert.deepEqual(order(client), ['one', 'three']);
  client.clear();
});

test('marking all as read flips read state in place and keeps order', async () => {
  const { client, module } = setup();
  const markAll = module.exports.useMarkAllNotificationsAsRead();

  await markAll.mutate();

  assert.deepEqual(order(client), ['one', 'two', 'three']);
  assert.ok(client.getQueryData(KEY).pages[0].items.every((item) => item.isRead));
  client.clear();
});

test('sorts newest first regardless of read state without mutating the input', () => {
  const { client, module } = setup();
  const input = [
    { id: 'read-new', isRead: true, createdAt: '2024-01-03T00:00:00Z' },
    { id: 'unread-old', isRead: false, createdAt: '2024-01-01T00:00:00Z' },
    { id: 'unread-new', isRead: false, createdAt: '2024-01-02T00:00:00Z' },
    { id: 'undated', isRead: false },
  ];

  assert.deepEqual(
    Array.from(module.exports.sortNotificationsNewestFirst(input), (item) => item.id),
    ['read-new', 'unread-new', 'unread-old', 'undated'],
  );
  assert.deepEqual(input.map((item) => item.id), ['read-new', 'unread-old', 'unread-new', 'undated']);
  client.clear();
});
