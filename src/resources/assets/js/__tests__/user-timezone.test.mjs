import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import axios from 'axios';

const rulesSource = (await readFile(new URL('../timezoneRules.js', import.meta.url), 'utf8'))
  .replace("'moment-timezone'", JSON.stringify(import.meta.resolve('moment-timezone')));
const rulesUrl = 'data:text/javascript;base64,' + Buffer.from(rulesSource).toString('base64');
const {getTimezoneRule, timezoneNames} = await import(rulesUrl);
const runtimeSource = (await readFile(new URL('../timezoneRuntime.js', import.meta.url), 'utf8'))
  .replace("'./timezoneRules.js'", JSON.stringify(rulesUrl));
const runtimeUrl = 'data:text/javascript;base64,' + Buffer.from(runtimeSource).toString('base64');
const {getBrowserTimezone} = await import(runtimeUrl);
const cityNameSource = await readFile(new URL('../timezoneCityNames.zh.js', import.meta.url), 'utf8');
const {default: cityNamesZh} = await import('data:text/javascript;base64,' + Buffer.from(cityNameSource).toString('base64'));
const source = (await readFile(new URL('../userTimezone.js', import.meta.url), 'utf8'))
  .replace("'./timezoneRuntime.js'", JSON.stringify(runtimeUrl))
  .replace("'./timezoneRules.js'", JSON.stringify(rulesUrl));
const {
  createTimezoneInitializer, getTimezoneCookie, getTimezoneCredential, getTimezoneOffset, getTimezoneSelection,
  loadAccountTimezone, setTimezoneCookie, setTimezoneSelection
} = await import(
  'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
);

// 模拟浏览器的 Cookie 读写，记录同一次写入使用的路径。
function cookieJar(t, initial = '') {
  const values = new Map();
  for (const cookie of initial.split(';').map(value => value.trim()).filter(Boolean)) {
    const equals = cookie.indexOf('=');
    values.set(cookie.slice(0, equals), cookie.slice(equals + 1));
  }
  const writes = [];
  const jar = {values, writes, reads: 0};
  globalThis.HOME = '/tenant';
  globalThis.document = {
    get cookie() {
      jar.reads++;
      return Array.from(values, ([key, value]) => key + '=' + value).join('; ');
    },
    set cookie(cookie) {
      writes.push(cookie);
      const [pair] = cookie.split(';');
      const equals = pair.indexOf('=');
      if (cookie.includes('Max-Age=0')) {
        values.delete(pair.slice(0, equals));
      } else {
        values.set(pair.slice(0, equals), pair.slice(equals + 1));
      }
    }
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.HOME;
  });
  return jar;
}

// 提供独立的浏览器存储，以验证租户和账号之间的隔离。
function selectionStorage(t) {
  const records = new Map();
  globalThis.TENANT = 'tenant-a';
  globalThis.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key)
  };
  t.after(() => {
    delete globalThis.localStorage;
    delete globalThis.TENANT;
  });
  return records;
}

test('账号时区查询区分无记录、异常响应和其他账号的数据', async() => {
  const query = res => loadAccountTimezone('admin', {post: async() => res});
  assert.deepEqual(await query({Status: 'OK', Return: null}), {timezone: null});
  assert.equal(await query({Status: 'ERROR'}), undefined);
  assert.equal(await query({Status: 'OK', Return: {userUuid: 'other', data: {timezone: 'Asia/Tokyo'}}}), undefined);
});

test('验证地区时区标识及其请求偏移', () => {
  const instant = Date.parse('2026-12-03T06:30:00Z');
  assert.equal(getTimezoneRule('Asia/Tokyo').name, 'Asia/Tokyo');
  assert.equal(getTimezoneRule('+09:00'), null);
  assert.equal(getTimezoneRule('Unknown/City'), null);
  assert.equal(getTimezoneOffset('Asia/Shanghai', instant), '+08:00');
  assert.equal(getTimezoneOffset('Asia/Tokyo', instant), '+09:00');
  assert.equal(getTimezoneOffset('Asia/Kathmandu', instant), '+05:45');
});

test('Cookie 偏移涵盖夏令时变化和浏览器时区回退', () => {
  const crossesMidnight = Date.parse('2026-12-03T16:30:00Z');
  assert.equal(getTimezoneOffset('Asia/Tokyo', crossesMidnight), '+09:00');
  assert.equal(getTimezoneOffset('America/New_York', Date.parse('2026-03-08T06:59:00Z')), '-05:00');
  assert.equal(getTimezoneOffset('America/New_York', Date.parse('2026-03-08T07:00:00Z')), '-04:00');
  assert.equal(getTimezoneOffset('', crossesMidnight), getTimezoneOffset(Intl.DateTimeFormat().resolvedOptions().timeZone, crossesMidnight));
});

test('账号未确认时直接放行，即使浏览器已有认证 Cookie', t => {
  const manager = createTimezoneInitializer(() => assert.fail('账号未知时不应读取设置'));
  assert.equal(manager.ensureRequestTimezone(), undefined);
  const jar = cookieJar(t, 'neatlogic_authorization=pending; neatlogic_timezone=+08:00');
  assert.equal(manager.ensureRequestTimezone(), undefined);
  assert.equal(jar.reads, 0);
  assert.deepEqual(jar.writes, []);
});

test('每次 F5 查询一次账号偏好覆盖旧缓存，即使偏移相同也更新城市', async(t) => {
  selectionStorage(t);
  const {writes} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+08:00');
  const user = {uuid: 'user-a', tokenHash: 'hash-a'};
  setTimezoneSelection(user.uuid, {timezone: 'Asia/Shanghai', offset: '+08:00'});
  let city = 'Asia/Tokyo';
  const load = t.mock.fn(async() => ({timezone: city}));
  await createTimezoneInitializer(load).initializeAccountTimezone(user, 'session-a');
  assert.equal(getTimezoneCookie(), '+09:00');
  setTimezoneCookie('-03:30');
  const reloaded = createTimezoneInitializer(load);
  await reloaded.initializeAccountTimezone(user, 'session-a');
  assert.equal(reloaded.ensureRequestTimezone(), undefined);
  assert.equal(getTimezoneCookie(), '+09:00');
  city = 'Asia/Seoul';
  await createTimezoneInitializer(load).initializeAccountTimezone(user, 'session-a');
  assert.deepEqual(getTimezoneSelection(user.uuid), {timezone: 'Asia/Seoul', offset: '+09:00'});
  assert.equal(load.mock.callCount(), 3);
  assert.deepEqual(writes, ['neatlogic_timezone=%2B09%3A00; Path=/tenant', 'neatlogic_timezone=-03%3A30; Path=/tenant', 'neatlogic_timezone=%2B09%3A00; Path=/tenant']);
});

test('首次查询缓存账号城市，运行中并发补齐 Cookie 不重复查询', async(t) => {
  selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=%GG');
  let calls = 0;
  const manager = createTimezoneInitializer(async uuid => {
    assert.equal(uuid, 'user-a');
    calls++;
    return 'Asia/Kathmandu';
  });
  await manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a');
  assert.equal(calls, 1);
  assert.equal(getTimezoneCookie(), '+05:45');
  values.delete('neatlogic_timezone');
  await Promise.all([manager.ensureRequestTimezone(), manager.ensureRequestTimezone()]);
  assert.equal(calls, 1);
  assert.equal(getTimezoneCookie(), '+05:45');
});

test('初始化期间有效 Cookie 直接放行，失效时复用正在执行的查询', async t => {
  selectionStorage(t);
  const {values, writes} = cookieJar(t, 'neatlogic_authorization=session; neatlogic_timezone=+01:00');
  let finish;
  const load = t.mock.fn(() => new Promise(resolve => { finish = resolve; }));
  const manager = createTimezoneInitializer(load);
  const pending = manager.initializeAccountTimezone({uuid: 'admin'}, 'session');
  assert.equal(manager.ensureRequestTimezone(), undefined);
  assert.equal(writes.length, 0);
  values.set('neatlogic_timezone', 'invalid');
  assert.equal(manager.ensureRequestTimezone(), pending);
  finish({timezone: 'Asia/Shanghai'});
  await pending;
  assert.equal(getTimezoneCookie(), '+08:00');
  assert.equal(load.mock.callCount(), 1);
});

test('旧设置不可用时采用浏览器偏移，浏览器也无偏移时留给后端兜底', async(t) => {
  selectionStorage(t);
  const {writes} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=-05:00');
  const browserOffset = getTimezoneOffset();
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => Number.NaN);
  const manager = createTimezoneInitializer(() => Promise.reject(new Error('读取失败')));
  await manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a');
  assert.equal(getTimezoneCookie(), '');
  assert.deepEqual(writes, ['neatlogic_timezone=; Path=/tenant; Max-Age=0']);

  t.mock.restoreAll();
  await manager.ensureRequestTimezone();
  assert.equal(getTimezoneCookie(), browserOffset);
});

test('切换账号后旧偏好响应不能覆盖新账号的时区', async(t) => {
  selectionStorage(t);
  const {values, writes} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+08:00');
  let resolveTimezone;
  const manager = createTimezoneInitializer(uuid => uuid === 'user-b' ? {timezone: 'Asia/Tokyo'} : new Promise(resolve => { resolveTimezone = resolve; }));
  const staleRequest = manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a');
  values.set('neatlogic_authorization', 'session-b');
  assert.equal(manager.ensureRequestTimezone(), undefined);
  assert.equal(manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a'), undefined);
  setTimezoneSelection('user-b', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  await manager.initializeAccountTimezone({uuid: 'user-b', tokenHash: 'hash-b'}, 'session-b');
  resolveTimezone('-03:30');
  await staleRequest;
  assert.equal(getTimezoneCookie(), '+09:00');
  assert.equal(writes.length, 1);
});

test('同一账号新登录重新查询，服务端已清空时覆盖旧城市缓存', async(t) => {
  selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+08:00');
  setTimezoneSelection('user-a', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  let city = 'Asia/Tokyo';
  const load = t.mock.fn(async() => ({timezone: city}));
  const manager = createTimezoneInitializer(load);
  await manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a');
  assert.equal(getTimezoneCookie(), '+09:00');
  values.set('neatlogic_authorization', 'session-b');
  city = '';
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => -600);
  await manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-b'}, 'session-b');
  assert.equal(getTimezoneCookie(), '+10:00');
  assert.equal(load.mock.callCount(), 2);
  assert.deepEqual(getTimezoneSelection('user-a'), {timezone: null, offset: '+10:00'});
});

test('绕过登录页复用原会话时仍应用浏览器时区', async(t) => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+01:00');
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => -480);
  const user = {uuid: 'user-a', tokenHash: 'same-hash'};
  setTimezoneSelection(user.uuid, {timezone: null, offset: '+08:00'});
  const load = () => ({timezone: ''});
  await createTimezoneInitializer(load).initializeAccountTimezone(user, 'session-a');
  setTimezoneCookie('+01:00');

  assert.equal(getTimezoneCookie(), '+01:00');
  await createTimezoneInitializer(load).initializeAccountTimezone(user, 'session-a');
  assert.equal(getTimezoneCookie(), '+08:00');
});

test('登出清除认证 Cookie 后，普通请求和未完成的旧查询都不再写时区', async(t) => {
  selectionStorage(t);
  const {values, writes} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+01:00');
  let finishLookup;
  const manager = createTimezoneInitializer(() => new Promise(resolve => { finishLookup = resolve; }));
  const pending = manager.initializeAccountTimezone({uuid: 'user-a', tokenHash: 'hash-a'}, 'session-a');
  values.delete('neatlogic_authorization');
  assert.equal(manager.ensureRequestTimezone(), undefined);
  finishLookup('+08:00');
  await pending;
  assert.equal(getTimezoneCookie(), '+01:00');
  assert.deepEqual(writes, []);
});

test('初始化期间手动保存的城市和 Cookie 不会被迟到的偏好覆盖', async(t) => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+08:00');
  let resolveTimezone;
  const manager = createTimezoneInitializer(() => new Promise(resolve => { resolveTimezone = resolve; }));
  const pending = manager.initializeAccountTimezone({uuid: 'user-a'}, 'session-a');
  setTimezoneSelection('user-a', {timezone: 'Asia/Kolkata', offset: '+05:30'});
  setTimezoneCookie('+05:30');
  resolveTimezone('-03:30');
  await pending;
  assert.equal(getTimezoneCookie(), '+05:30');
});

test('同一偏移可保存不同城市，记录按租户和账号隔离', t => {
  selectionStorage(t);
  assert.equal(setTimezoneSelection('user-a', {timezone: 'Asia/Shanghai', offset: '+08:00'}), true);
  assert.deepEqual(getTimezoneSelection('user-a'), {timezone: 'Asia/Shanghai', offset: '+08:00'});
  assert.equal(setTimezoneSelection('user-a', {timezone: 'Asia/Singapore', offset: '+08:00'}), true);
  assert.deepEqual(getTimezoneSelection('user-a'), {timezone: 'Asia/Singapore', offset: '+08:00'});
  assert.equal(getTimezoneSelection('user-b'), null);
  globalThis.TENANT = 'tenant-b';
  assert.equal(getTimezoneSelection('user-a'), null);
  assert.equal(setTimezoneSelection('', {timezone: null, offset: '+08:00'}), false);
});

test('主动清空会覆盖城市记录，存储损坏时仍可读取实际 Cookie', t => {
  const records = selectionStorage(t);
  cookieJar(t, 'neatlogic_timezone=+09:00');
  assert.equal(setTimezoneSelection('user-a', {timezone: null, offset: '+09:00'}), true);
  assert.deepEqual(getTimezoneSelection('user-a'), {timezone: null, offset: '+09:00'});
  const key = records.keys().next().value;
  records.set(key, 'invalid');
  assert.equal(getTimezoneSelection('user-a'), null);
  assert.equal(getTimezoneCookie(), '+09:00');
});

const commonSource = (await readFile(new URL('../../../api/common/index.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '').replace('export default common;', 'common;');

const httpSource = (await readFile(new URL('../../../api/http.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '').replace(/^export \{[^}]*\};$/gm, '').replace('export default instance;', 'instance;');

const actionSource = (await readFile(new URL('../../../store/action.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '').replace('export async function', 'async function')
  .replace('export default Actions;', '({getCurrentPageUser, actions: Actions});');

const topMenuSource = (await readFile(new URL('../../../store/modules/topMenu.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '').replace('export default {', '({').trim().replace(/};$/, '});');

// 运行真实 Axios 拦截器与业务页账号加载流程，仅模拟网络传输和页面依赖。
function currentUserApi(manager, adapter) {
  manager ||= createTimezoneInitializer();
  const instance = vm.runInNewContext(httpSource, {
    axios, Blob, Vue: {prototype: {}}, BASEURLPREFIX: '', AUTHTYPE: '',
    ensureRequestTimezone: manager.ensureRequestTimezone, timezonePageIsStale: manager.timezonePageIsStale, utils: {getUserInfo: () => null}, $t: key => key, console
  });
  instance.defaults.adapter = async config => ({
    status: 200, request: {}, config, data: await adapter(config.url, config)
  });
  const commonApi = vm.runInNewContext(commonSource, {axios: instance});
  const page = vm.runInNewContext(actionSource, {commonApi, http: instance, getTimezoneCredential, ...manager, console});
  return {...page, commonApi, instance};
}

test('定制入口每次刷新确认 UUID 后只查询一次账号偏好', async t => {
  selectionStorage(t);
  const {writes, values} = cookieJar(t, 'neatlogic_timezone=+01:00');
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  const load = t.mock.fn(async() => ({timezone: 'Asia/Shanghai'}));
  const identity = t.mock.fn(async(url, config) => {
    assert.equal(url, '/api/rest/user/current/get');
    assert.equal(config.skipTimezoneCookie, undefined);
    return {Status: 'OK', Return: {uuid: 'admin'}};
  });
  for (let visit = 0; visit < 3; visit++) {
    const manager = createTimezoneInitializer(load);
    assert.equal(manager.ensureRequestTimezone(), undefined);
    await currentUserApi(manager, identity).getCurrentPageUser();
    await manager.ensureRequestTimezone();
    if (visit === 0) {
      values.set('neatlogic_timezone', '+01:00');
      manager.ensureRequestTimezone();
      assert.equal(getTimezoneCookie(), '+01:00');
    }
  }
  assert.equal(getTimezoneCookie(), '+08:00');
  assert.equal(identity.mock.callCount(), 3);
  assert.equal(load.mock.callCount(), 3);
  assert.equal(writes.length, 2);
});

test('浏览器 B 只刷新业务页就获得最新城市及清空结果，后续请求不查询偏好', async t => {
  selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_authorization=session-b; neatlogic_timezone=+01:00');
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => 210);
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  const uuid = 'admin';
  for (const [row, city, offset] of [
    [{userUuid: uuid, data: {timezone: 'Asia/Shanghai', offset: '+08:00'}}, 'Asia/Shanghai', '+08:00'],
    [{userUuid: uuid, data: {timezone: ''}}, null, '-03:30'],
    [null, null, '-03:30']
  ]) {
    let count = 0;
    if (!row) setTimezoneSelection(uuid, {timezone: 'Asia/Tokyo', offset: '+09:00'});
    const api = currentUserApi(null, async(url, config) => {
      if (url === '/api/rest/user/current/get') return {Status: 'OK', Return: {uuid}};
      if (url === '/api/rest/user/data/get') {
        assert.deepEqual(JSON.parse(config.data), {type: 'timezone'});
        count++;
        return {Status: 'OK', Return: row};
      }
      assert.equal(getTimezoneCookie(), offset);
      return {Status: 'OK'};
    });
    await api.getCurrentPageUser();
    await Promise.all([api.instance.post('/business/a'), api.instance.post('/business/b')]);
    assert.deepEqual(getTimezoneSelection(uuid), {timezone: city, offset});
    values.delete('neatlogic_timezone');
    await api.instance.post('/business/c');
    assert.equal(count, 1);
    assert.equal(getTimezoneCookie(), offset);
  }
});

test('刷新查询失败时保留账号缓存，普通请求不重试', async t => {
  selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+01:00');
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  const load = t.mock.fn(async() => { throw new Error('模拟断网'); });
  const manager = createTimezoneInitializer(load);
  await manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  values.delete('neatlogic_timezone');
  await manager.ensureRequestTimezone();
  assert.equal(getTimezoneCookie(), '+09:00');
  assert.equal(load.mock.callCount(), 1);
});

test('身份请求期间已有凭据变化时保留原响应，不重试也不写旧账号的时区', async t => {
  selectionStorage(t);
  const {values, writes} = cookieJar(t, 'neatlogic_authorization=old; neatlogic_timezone=+01:00');
  setTimezoneSelection('old-user', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  const original = {Status: 'OK', Return: {uuid: 'old-user'}};
  const identity = t.mock.fn(async() => {
    values.set('neatlogic_authorization', 'new');
    return original;
  });
  assert.equal(await currentUserApi(createTimezoneInitializer(t.mock.fn()), identity).getCurrentPageUser(), original);
  assert.equal(identity.mock.callCount(), 1);
  assert.deepEqual(writes, []);
});

test('业务页等待时区初始化，读取失败时仍返回原账号信息', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session');
  let finish;
  const manager = createTimezoneInitializer(() => new Promise((resolve, reject) => { finish = reject; }));
  const original = {Status: 'OK', Return: {uuid: 'admin'}};
  const api = currentUserApi(manager, async() => original);
  const pending = api.getCurrentPageUser();
  await new Promise(resolve => setImmediate(resolve));
  finish(new Error('无法读取旧偏好'));
  assert.equal(await pending, original);
  assert.equal(getTimezoneCookie(), getTimezoneOffset());
});

test('身份接口失败时不处理时区，调用方收到原错误', async t => {
  selectionStorage(t);
  const {writes} = cookieJar(t, 'neatlogic_timezone=+01:00');
  const load = t.mock.fn();
  const failure = new Error('身份请求失败');
  const identity = t.mock.fn((url, config) => {
    failure.response = {status: 404, config, data: {Message: '身份接口不可用'}};
    throw failure;
  });
  await assert.rejects(currentUserApi(createTimezoneInitializer(load), identity).getCurrentPageUser(), err => err === failure);
  assert.equal(identity.mock.callCount(), 1);
  assert.equal(load.mock.callCount(), 0);
  assert.equal(writes.length, 0);
});

test('首次 SSO 签发凭证时正常初始化，不额外查询身份', async t => {
  selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_timezone=+01:00');
  const load = t.mock.fn(async() => '+05:30');
  const identity = t.mock.fn(async() => {
    values.set('neatlogic_authorization', 'new');
    return {Status: 'OK', Return: {uuid: 'admin'}};
  });
  const manager = createTimezoneInitializer(load);
  await currentUserApi(manager, identity).getCurrentPageUser();
  // 初始化已完成，普通请求无需再查账号偏好。
  await manager.ensureRequestTimezone();
  assert.equal(identity.mock.callCount(), 1);
  assert.equal(load.mock.callCount(), 1);
  assert.equal(getTimezoneCookie(), '+05:30');
});

test('浏览器偏移变化后回显生效时区，不提示用户重复保存', async() => {
  const sfc = await readFile(new URL('../../../../views/pages/framework/users/user-setting-timezone.vue', import.meta.url), 'utf8');
  const definition = sfc.split('<script>')[1].split('</script>')[0].split('export default ')[1].trim().replace(/;$/, '');
  const {computed} = vm.runInNewContext('(' + definition + ')');
  const state = {savedSelection: {timezone: null, offset: '+01:00'}, draftTimezone: undefined, activeOffset: '+08:00'};
  state.selectedOffset = computed.selectedOffset.call(state);
  assert.equal(state.selectedOffset, '+08:00');
  assert.equal(computed.dirty.call(state), false);
});

test('原账号接口没有时区副作用，缺少已确认 UUID 的响应不初始化', async t => {
  selectionStorage(t);
  const {writes} = cookieJar(t, 'neatlogic_timezone=+01:00');
  const load = t.mock.fn(async() => '+08:00');
  let response = {Status: 'OK', Return: {uuid: 'admin'}};
  const api = currentUserApi(createTimezoneInitializer(load), async() => response);
  assert.equal(await api.commonApi.getCurrentUser(), response);
  response = {Status: 'OK', Return: {}};
  assert.equal(await api.getCurrentPageUser(), response);
  assert.equal(load.mock.callCount(), 0);
  assert.deepEqual(writes, []);
});

test('业务页启动与账号信息更新共用同一次时区初始化，切换 UUID 后重新校准', async t => {
  selectionStorage(t);
  const {writes} = cookieJar(t, 'neatlogic_authorization=c; neatlogic_timezone=+01:00');
  let uuid = 'admin';
  const load = t.mock.fn(async user => user === 'admin' ? '+08:00' : '+09:00');
  const identities = t.mock.fn(async url => url === '/api/rest/user/current/get'
    ? {Status: 'OK', Return: {uuid, userAuthList: []}} : {Status: 'OK', Return: []});
  const api = currentUserApi(createTimezoneInitializer(load), identities);
  const menu = vm.runInNewContext(topMenuSource, {
    ...api, getRouterConfig: () => ({}), geRouterMenuTypeList: () => [], GLOBAL_PAGELIST: ''
  });
  const commit = t.mock.fn();
  await menu.actions.getModuleList({commit, state: menu.state});
  assert.equal(getTimezoneCookie(), '+08:00');
  await api.actions.getUserInfo({commit});
  assert.equal(load.mock.callCount(), 1);
  uuid = 'other';
  await api.actions.getUserInfo({commit});
  assert.equal(getTimezoneCookie(), '+09:00');
  assert.equal(writes.length, 2);
  assert.equal(commit.mock.calls.at(-1).arguments[1].uuid, 'other');
});

// 执行设置页、账号偏好 API 和 Axios 拦截器，只替换网络传输。
async function timezonePanel(adapter) {
  const manager = createTimezoneInitializer();
  const client = vm.runInNewContext(httpSource, {
    axios, Blob, Vue: {prototype: {}}, BASEURLPREFIX: '', AUTHTYPE: '',
    ensureRequestTimezone: manager.ensureRequestTimezone, timezonePageIsStale: manager.timezonePageIsStale,
    utils: {getUserInfo: () => null}, $t: key => key, console
  });
  client.defaults.adapter = async config => ({
    status: 200, request: {}, config, data: await adapter(config.url, JSON.parse(config.data))
  });
  const apiSource = await readFile(new URL('../../../api/framework/users/user.js', import.meta.url), 'utf8');
  const user = vm.runInNewContext('(' + apiSource.split('export default ')[1].trim().replace(/;$/, '') + ')', {axios: client});
  const sfc = await readFile(new URL('../../../../views/pages/framework/users/user-setting-timezone.vue', import.meta.url), 'utf8');
  const definition = sfc.split('<script>')[1].split('</script>')[0].split('export default ')[1].trim().replace(/;$/, '');
  const options = vm.runInNewContext('(' + definition + ')', {
    ...manager, getTimezoneOffset, getTimezoneCookie, getTimezoneCredential,
    getBrowserTimezone, getTimezoneRule, timezoneNames, cityNamesZh, browserTimezoneOption: 'browser', Date, console
  });
  const panel = {
    ...options.data(), ...options.methods, active: true, userUuid: 'admin',
    $i18n: {locale: 'zh'}, $api: {framework: {user}}, $Message: {success() {}, error() {}}, $t: key => key
  };
  for (const key of Object.keys(options.computed).filter(key => key !== 'userUuid')) {
    Object.defineProperty(panel, key, {get: () => options.computed[key].call(panel)});
  }
  await manager.initializeAccountTimezone({uuid: panel.userUuid}, getTimezoneCredential(), client);
  panel.refreshTimezone();
  return panel;
}

test('缺少新版 Intl 时区功能时仍可搜索纽约并保存地区和当前偏移', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  t.mock.timers.enable({apis: ['Date'], now: Date.UTC(2026, 6, 15, 12)});
  t.mock.method(Intl.DateTimeFormat.prototype, 'formatToParts', () => assert.fail('地区偏移不依赖 Intl.formatToParts'));
  t.mock.method(Intl, 'supportedValuesOf', () => assert.fail('时区列表不依赖 Intl.supportedValuesOf'));
  const requests = [];
  const panel = await timezonePanel(async(url, data) => {
    requests.push({url, data});
    return {Status: 'OK', Return: null};
  });
  assert.ok(panel.timezoneOptions.length > 400);
  assert.ok(panel.timezoneOptions.find(option => option.value === 'America/New_York').searchText.includes('纽约'));
  assert.ok(panel.timezoneOptions.find(option => option.value === 'America/New_York').searchText.includes('New York'));
  panel.selectTimezone('America/New_York');
  assert.equal(panel.selectedOffset, '-04:00');
  await panel.saveTimezone();
  assert.deepEqual(requests.at(-1).data, {type: 'timezone', timezone: 'America/New_York', offset: '-04:00'});
  assert.equal(getTimezoneCookie(), '-04:00');
  panel.previewTime = Date.parse('2026-12-03T16:30:00Z');
  assert.match(panel.formatPreview('+09:00'), /12月4日\s+01:30/);
});

test('保存城市和清空均写账号接口，另一浏览器可回显城市或改用自身偏移', async t => {
  const local = selectionStorage(t);
  const {values} = cookieJar(t, 'neatlogic_authorization=session-a');
  const saved = [];
  let gets = 0;
  let browser = -480;
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => browser);
  const adapter = async(url, data) => {
    if (url === '/api/rest/user/data/save') {
      saved.push(data);
      return {Status: 'OK'};
    }
    assert.equal(url, '/api/rest/user/data/get');
    assert.deepEqual(data, {type: 'timezone'});
    gets++;
    return {Status: 'OK', Return: saved.length ? {userUuid: 'admin', data: saved.at(-1)} : null};
  };
  const first = await timezonePanel(adapter);
  first.selectTimezone('Asia/Singapore');
  await first.saveTimezone();
  assert.deepEqual(saved[0], {type: 'timezone', timezone: 'Asia/Singapore', offset: '+08:00'});
  local.clear();
  values.delete('neatlogic_timezone');
  browser = -540;
  const second = await timezonePanel(adapter);
  assert.equal(gets, 2);
  assert.equal(second.selectedTimezone, 'Asia/Singapore');
  assert.equal(second.activeOffset, '+08:00');
  second.selectTimezone(null);
  await second.saveTimezone();
  assert.deepEqual(saved[1], {type: 'timezone', timezone: ''});
  assert.equal(getTimezoneCookie(), '+09:00');
  // 另一个浏览器切换面板只读旧缓存，整页刷新后才取得服务端已清空的偏好。
  browser = 210;
  setTimezoneSelection('admin', {timezone: 'Asia/Singapore', offset: '+08:00'});
  setTimezoneCookie('+08:00');
  first.refreshTimezone();
  first.onTimezoneOpen(true);
  assert.equal(first.selectedTimezone, 'Asia/Singapore');
  assert.equal(gets, 2);
  const reloaded = await timezonePanel(adapter);
  assert.equal(gets, 3);
  assert.equal(reloaded.selectedTimezone, 'browser');
  assert.equal(reloaded.activeOffset, '-03:30');
  assert.equal(getTimezoneSelection('admin').timezone, null);
  assert.equal(saved.length, 2);
});

test('本地缓存无法写入时，重复进入面板仍回显初始化或保存的城市，不增加查询', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  t.mock.method(localStorage, 'setItem', () => { throw new Error('模拟存储写入失败'); });
  const requests = [];
  const panel = await timezonePanel(async url => {
    requests.push(url);
    return {Status: 'OK', Return: {userUuid: 'admin', data: {timezone: 'Asia/Shanghai'}}};
  });
  assert.equal(panel.selectedTimezone, 'Asia/Shanghai');
  panel.selectTimezone('Asia/Singapore');
  panel.refreshTimezone();
  assert.equal(panel.selectedTimezone, 'Asia/Singapore');
  assert.equal(panel.dirty, true);
  await panel.saveTimezone();
  panel.refreshTimezone();
  assert.equal(panel.selectedTimezone, 'Asia/Singapore');
  assert.equal(panel.dirty, false);
  assert.deepEqual(requests, ['/api/rest/user/data/get', '/api/rest/user/data/save']);
});

test('保存处理中防止重复提交，失败保留原 Cookie、已保存城市和草稿', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  let finish;
  let count = 0;
  const panel = await timezonePanel(async(url) => {
    if (url === '/api/rest/user/data/get') {
      return {Status: 'OK', Return: {userUuid: 'admin', data: {type: 'timezone', timezone: 'Asia/Tokyo', offset: '+09:00'}}};
    }
    assert.equal(url, '/api/rest/user/data/save');
    count++;
    return new Promise(resolve => { finish = resolve; });
  });
  panel.selectTimezone('Asia/Shanghai');
  const pending = panel.saveTimezone();
  await panel.saveTimezone();
  assert.equal(panel.saving, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(count, 1);
  finish({Status: 'ERROR'});
  await pending;
  assert.equal(panel.saving, false);
  assert.equal(panel.dirty, true);
  assert.equal(panel.draftTimezone, 'Asia/Shanghai');
  assert.equal(getTimezoneSelection('admin').timezone, 'Asia/Tokyo');
  assert.equal(getTimezoneCookie(), '+09:00');
});

test('当前偏移相同的不同地区仍触发刷新，连续变更只刷新一次', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  t.mock.timers.enable({apis: ['Date'], now: Date.UTC(2026, 0, 15, 12)});
  const activate = t.mock.fn(() => true);
  const reload = t.mock.fn();
  const manager = createTimezoneInitializer(async() => ({timezone: 'America/New_York', offset: '-05:00'}), {activate, reload});
  await manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  assert.deepEqual(activate.mock.calls[0].arguments, ['America/New_York']);
  manager.applySavedTimezone('admin', 'America/Lima');
  assert.equal(getTimezoneCookie(), '-05:00');
  assert.equal(reload.mock.callCount(), 1);
  manager.applySavedTimezone('admin', null);
  assert.equal(getTimezoneCookie(), getTimezoneOffset());
  assert.equal(manager.timezonePageIsStale(), true);
  manager.applySavedTimezone('admin', 'Asia/Tokyo');
  assert.equal(reload.mock.callCount(), 1);
});

test('同一地区使用当前季节的请求偏移，忽略账号旧偏移并在切换时无需刷新', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  t.mock.timers.enable({apis: ['Date'], now: Date.UTC(2026, 2, 8, 6, 59)});
  const reload = t.mock.fn();
  const manager = createTimezoneInitializer(async() => ({timezone: 'America/New_York', offset: '+09:00'}), {activate: () => true, reload});
  await manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  assert.equal(getTimezoneCookie(), '-05:00');
  t.mock.timers.setTime(Date.UTC(2026, 2, 8, 7, 0));
  assert.equal(manager.timezonePageIsStale(), false);
  assert.equal(getTimezoneCookie(), '-04:00');
  assert.equal(reload.mock.callCount(), 0);
});

test('其他标签页切换偏移时取消带旧业务时间的请求', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  const reload = t.mock.fn();
  const manager = createTimezoneInitializer(async() => ({timezone: 'America/New_York', offset: '-05:00'}), {activate: () => true, reload});
  await manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  const adapter = t.mock.fn(async() => ({Status: 'OK'}));
  const api = currentUserApi(manager, adapter);
  await api.commonApi.getCurrentUser();
  assert.equal(adapter.mock.callCount(), 1);
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  setTimezoneCookie('+09:00');
  await assert.rejects(api.commonApi.getCurrentUser(), error => axios.isCancel(error));
  assert.equal(adapter.mock.callCount(), 1);
  assert.equal(reload.mock.callCount(), 1);
});

test('无法启用接管时，使用浏览器偏移并保留账号偏好', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a');
  t.mock.method(Date.prototype, 'getTimezoneOffset', () => 60);
  setTimezoneSelection('admin', {timezone: 'Asia/Tokyo', offset: '+09:00'});
  const manager = createTimezoneInitializer(async() => undefined, {activate: () => false, reload: () => assert.fail('进入重复刷新')});
  await manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  assert.equal(getTimezoneCookie(), '-01:00');
  assert.equal(getTimezoneSelection('admin').offset, '+09:00');
  setTimezoneCookie('+09:00');
  assert.equal(manager.timezonePageIsStale(), false);
  assert.equal(getTimezoneCookie(), '-01:00');
});

test('初始化读偏好期间 Cookie 被其他页面修改时识别本页和请求的偏移差异', async t => {
  selectionStorage(t);
  cookieJar(t, 'neatlogic_authorization=session-a; neatlogic_timezone=+08:00');
  let finish;
  const reload = t.mock.fn();
  const manager = createTimezoneInitializer(() => new Promise(resolve => { finish = resolve; }), {activate: () => true, reload});
  const initialized = manager.initializeAccountTimezone({uuid: 'admin'}, 'session-a');
  setTimezoneCookie('+09:00');
  finish({timezone: 'America/New_York', offset: '-05:00'});
  await initialized;
  assert.equal(getTimezoneCookie(), '+09:00');
  assert.equal(manager.timezonePageIsStale(), true);
  assert.equal(reload.mock.callCount(), 1);
});
