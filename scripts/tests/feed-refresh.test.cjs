const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { QueryClient } = require('@tanstack/react-query');

function loadRefreshFeed(fetchImpl) {
  const code = ts.transpileModule(
    fs.readFileSync(path.resolve(__dirname, '../../services/feed/refreshFeed.ts'), 'utf8'),
    { compilerOptions: { module: ts.ModuleKind.CommonJS } },
  ).outputText;

  const module = { exports: {} };
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    require: (name) => {
      if (name === './feedServices') {
        return {
          fetchForYouFeed: (args) => fetchImpl('forYou', args),
          fetchFollowingFeed: (args) => fetchImpl('following', args),
        };
      }
      throw new Error(name);
    },
  });

  return module.exports;
}

function page(id) {
  return { posts: [{ id }], hasMore: true, nextCursor: `cursor-${id}` };
}

test('refresh replaces every cached page with one fresh first page', async () => {
  const client = new QueryClient();
  const calls = [];
  const { refreshFeed } = loadRefreshFeed(async (feed, args) => {
    calls.push({ feed, cursor: args.pageParam });
    return page('fresh-1');
  });

  client.setQueryData(['forYouFeed'], {
    pages: [page('old-1'), page('old-2'), page('old-3')],
    pageParams: [undefined, 'old-c1', 'old-c2'],
  });

  await refreshFeed(client, 'forYou');

  const data = client.getQueryData(['forYouFeed']);
  assert.equal(data.pages.length, 1, 'loaded pages are discarded');
  assert.equal(data.pageParams.length, 1, 'pagination restarts from page 1');
  assert.equal(data.pageParams[0], undefined);
  assert.equal(data.pages[0].posts[0].id, 'fresh-1');
  assert.deepEqual(calls, [{ feed: 'forYou', cursor: undefined }], 'only page 1 is requested');
  client.clear();
});

test('a failed refresh keeps the existing pages', async () => {
  const client = new QueryClient();
  const { refreshFeed } = loadRefreshFeed(async () => {
    throw new Error('network down');
  });

  const existing = {
    pages: [page('old-1'), page('old-2')],
    pageParams: [undefined, 'old-c1'],
  };
  client.setQueryData(['forYouFeed'], existing);

  await assert.rejects(refreshFeed(client, 'forYou'), /network down/);

  assert.deepEqual(client.getQueryData(['forYouFeed']), existing);
  client.clear();
});

test('following refresh targets the following feed key', async () => {
  const client = new QueryClient();
  const calls = [];
  const { refreshFeed } = loadRefreshFeed(async (feed) => {
    calls.push(feed);
    return page('fresh-following');
  });

  client.setQueryData(['forYouFeed'], { pages: [page('for-you')], pageParams: [undefined] });
  client.setQueryData(['followingFeed'], {
    pages: [page('old-1'), page('old-2')],
    pageParams: [undefined, 'old-c1'],
  });

  await refreshFeed(client, 'following');

  assert.deepEqual(calls, ['following']);
  assert.equal(client.getQueryData(['followingFeed']).pages.length, 1);
  assert.equal(client.getQueryData(['followingFeed']).pages[0].posts[0].id, 'fresh-following');
  assert.equal(client.getQueryData(['forYouFeed']).pages[0].posts[0].id, 'for-you', 'other feed untouched');
  client.clear();
});
