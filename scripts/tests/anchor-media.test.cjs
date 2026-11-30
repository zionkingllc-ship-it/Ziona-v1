const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadMedia() {
  const file = path.resolve(__dirname, '../../utils/circles/anchorMedia.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports }, { filename: file });
  return module.exports;
}

const { getAnchorKind, getAnchorPreviewImage, isVideoAnchor } = loadMedia();

test('image anchors prefer the thumbnail over the full media URL', () => {
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'image',
      anchorThumbnail: 'https://cdn/thumb.jpg',
      anchorImage: 'https://cdn/image.jpg',
      mediaUrl: 'https://cdn/full.jpg',
    }),
    'https://cdn/thumb.jpg',
  );
});

test('video anchors never use mediaUrl as an image source', () => {
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'video',
      mediaUrl: 'https://cdn/anchor.mp4',
      anchorVideo: 'https://cdn/anchor.mp4',
    }),
    null,
  );
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'video',
      mediaUrl: 'https://cdn/anchor.mp4',
      anchorImage: 'https://cdn/poster.jpg',
    }),
    'https://cdn/poster.jpg',
  );
});

test('text anchors use their background image, not mediaUrl', () => {
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'text',
      mediaUrl: 'https://cdn/legacy.jpg',
      backgroundImage: 'https://cdn/background.jpg',
    }),
    'https://cdn/background.jpg',
  );
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'bible_verse',
      mediaUrl: 'https://cdn/legacy.jpg',
      backgroundImage: 'https://cdn/background.jpg',
    }),
    'https://cdn/background.jpg',
  );
});

test('image and image_text anchors fall back from image to mediaUrl to background', () => {
  const base = { anchorType: 'image_text' };
  assert.equal(getAnchorPreviewImage({ ...base, anchorImage: 'https://cdn/a.jpg', mediaUrl: 'https://cdn/b.jpg' }), 'https://cdn/a.jpg');
  assert.equal(getAnchorPreviewImage({ ...base, mediaUrl: 'https://cdn/b.jpg', backgroundImage: 'https://cdn/c.jpg' }), 'https://cdn/b.jpg');
  assert.equal(getAnchorPreviewImage({ ...base, backgroundImage: 'https://cdn/c.jpg' }), 'https://cdn/c.jpg');
});

test('blank values are ignored', () => {
  assert.equal(
    getAnchorPreviewImage({
      anchorType: 'image',
      anchorThumbnail: '   ',
      anchorImage: '',
      mediaUrl: 'https://cdn/full.jpg',
    }),
    'https://cdn/full.jpg',
  );
});

test('anchor kind and video detection handle legacy type field', () => {
  assert.equal(getAnchorKind({ type: 'video' }), 'video');
  assert.equal(isVideoAnchor({ anchorType: 'VIDEO' }), false);
  assert.equal(isVideoAnchor({ type: 'video' }), true);
});
