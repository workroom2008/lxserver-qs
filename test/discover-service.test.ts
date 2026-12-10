import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// discoverService 的导入链（qishuiClient -> syncDownloadTask -> @/user/data）
// 在模块加载时就要读 global.lx.dataPath / userPath，与生产启动顺序一致：
// 先备好 global.lx，再动态导入被测模块（静态 import 会在文件体执行前加载）。
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lx-discover-test-'));
const dataPath = path.join(tmpRoot, 'data');
const userPath = path.join(tmpRoot, 'users');
fs.mkdirSync(dataPath, { recursive: true });
fs.mkdirSync(userPath, { recursive: true });
fs.writeFileSync(path.join(dataPath, 'serverInfo.json'), JSON.stringify({ serverId: 'test', version: 2 }));
;(globalThis as any).lx = {
    dataPath,
    userPath,
    config: { users: [], maxSnapshotNum: 5, 'list.addMusicLocationType': 'top' },
};

let DEFAULT_CONVERT_ORDER: any;
let isPlayableSource: any;
let normalizeConvertOrder: any;
let normalizePlayableSong: any;
let convertSongToPlayable: any;
let normalizeSourceList: any;

before(async () => {
    const songConverter = await import('../src/server/discover/songConverter');
    DEFAULT_CONVERT_ORDER = songConverter.DEFAULT_CONVERT_ORDER;
    isPlayableSource = songConverter.isPlayableSource;
    normalizeConvertOrder = songConverter.normalizeConvertOrder;
    normalizePlayableSong = songConverter.normalizePlayableSong;
    convertSongToPlayable = songConverter.convertSongToPlayable;
    const discoverService = await import('../src/server/discover/discoverService');
    normalizeSourceList = discoverService.normalizeSourceList;
});

describe('discover songConverter', () => {
    it('normalizeConvertOrder preserves valid order and fills missing defaults', () => {
        const result = normalizeConvertOrder(['wy', 'tx']);
        assert.deepEqual(result, ['wy', 'tx', 'kw', 'kg', 'mg']);
        assert.deepEqual(normalizeConvertOrder([]), DEFAULT_CONVERT_ORDER);
        assert.deepEqual(normalizeConvertOrder('kg, wy'), ['kg', 'wy', 'tx', 'kw', 'mg']);
    });

    it('isPlayableSource distinguishes built-in musicSdk sources from qishui and ytm', () => {
        assert.equal(isPlayableSource('tx'), true);
        assert.equal(isPlayableSource('wy'), true);
        assert.equal(isPlayableSource('kg'), true);
        assert.equal(isPlayableSource('kw'), true);
        assert.equal(isPlayableSource('mg'), true);
        assert.equal(isPlayableSource('qishui'), false);
        assert.equal(isPlayableSource('ytm'), false);
    });

    it('normalizeSourceList accepts ytm as a valid discover source', () => {
        assert.deepEqual(normalizeSourceList(['ytm', 'tx', 'invalid'], ['tx']), ['ytm', 'tx']);
    });

    it('normalizePlayableSong maps raw search item into clean lxserver song shape', () => {
        const song = normalizePlayableSong(
            {
                songmid: '001234',
                name: '晴天',
                singer: '周杰伦',
                albumName: '叶惠美',
                interval: '04:29',
                img: 'https://example.com/cover.jpg',
            },
            'tx'
        );
        assert.ok(song);
        assert.equal(song.id, 'tx_001234');
        assert.equal(song.source, 'tx');
        assert.equal(song.name, '晴天');
        assert.equal(song.singer, '周杰伦');
        assert.equal(song.albumName, '叶惠美');
        assert.equal(song.meta?.songId, '001234');
    });

    it('convertSongToPlayable passes through native playable song without re-searching', async () => {
        const nativeSong = {
            id: 'tx_001234',
            source: 'tx' as const,
            songmid: '001234',
            name: '晴天',
            singer: '周杰伦',
            interval: '04:29',
        };
        const out = await convertSongToPlayable(nativeSong, ['wy', 'tx']);
        assert.ok(out);
        assert.equal(out.id, 'tx_001234');
        assert.equal(out.source, 'tx');
    });
});
