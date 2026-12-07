import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const rulesSource = (await readFile(new URL('../timezoneRules.js', import.meta.url), 'utf8'))
  .replace("'moment-timezone'", JSON.stringify(import.meta.resolve('moment-timezone')));
const {getTimezoneRule} = await import('data:text/javascript;base64,' + Buffer.from(rulesSource).toString('base64'));
const source = (await readFile(new URL('../timezoneRuntime.js', import.meta.url), 'utf8'))
  .replace(/^import .+\n/gm, '').replace(/^export /gm, '');

// 在隔离环境内模拟旧版 Intl 拒绝数字时区。每个用例可恢复原生 API。
function realm() {
  const context = vm.createContext({console, getTimezoneRule});
  vm.runInContext(
    "const Native = Intl.DateTimeFormat; let rejected = 0; Intl.DateTimeFormat = new Proxy(Native, {construct(target,args,newTarget){if(/^[+-]/.test(args[1]?.timeZone)){rejected++;throw new RangeError('unsupported');}return Reflect.construct(target,args,newTarget);}});",
    context
  );
  vm.runInContext(source, context);
  return code => vm.runInContext(code, context);
}

test('固定偏移支持跨日和 DST，保持真实时间戳及 UTC 输入', () => {
  const run = realm();
  assert.equal(run("applyRuntimeTimezone('-05:00')"), true);
  assert.equal(run('new Date(2026, 2, 8, 2, 30).toISOString()'), '2026-03-08T07:30:00.000Z');
  assert.equal(run('new Date(2026, 10, 1, 1, 30).toISOString()'), '2026-11-01T06:30:00.000Z');
  assert.equal(run("new Date('2026-12-07').toISOString()"), '2026-12-07T00:00:00.000Z');
  assert.equal(run("new Date('2026-12-07T09:00:00+08:00').toISOString()"), '2026-12-07T01:00:00.000Z');
  assert.equal(run("new Date({valueOf: () => '2026/12/07 09:00:00.123456'}).toISOString()"), '2026-12-07T14:00:00.123Z');
  assert.equal(run("new Date(Date.parse('Dec 7, 2026 09:00:00')).getHours()"), 9);
  assert.equal(run("class Child extends Date{}; new Child() instanceof Child"), true);
  assert.equal(run("let instant = new Date('2026-12-07T14:30:00Z'); instant.setHours(0,0,0,0); instant.toISOString()"), '2026-12-07T05:00:00.000Z');
  assert.equal(run('Math.abs(new Date().getTime() - Date.now()) < 1000'), true);
});

test('Intl 只用 UTC 和显式地区，可直接调用原型，并返回正确时区标识', () => {
  const run = realm();
  assert.equal(run("applyRuntimeTimezone('+05:45')"), true);
  const res = run(`
    const t = Date.parse('2026-12-07T14:30:00Z');
    const fields = {hour:'2-digit', minute:'2-digit', hour12:false};
    const f = new Intl.DateTimeFormat('en-GB', {...fields,timeZoneName:'short'});
    JSON.stringify([
      f.format(t),
      Intl.DateTimeFormat.prototype.formatToParts.call(f,t).map(p => p.value).join(''),
      f.resolvedOptions().timeZone,
      new Intl.DateTimeFormat('en-GB',{...fields,timeZone:f.resolvedOptions().timeZone}).format(t),
      new Date(t).toLocaleTimeString('en-GB',{...fields,timeZoneName:'short'}),
      new Intl.DateTimeFormat('en-GB',{...fields,timeZone:'Asia/Shanghai'}).format(t),
      rejected
    ])
  `);
  assert.deepEqual(JSON.parse(res), ['20:15 GMT+05:45', '20:15 GMT+05:45', '+05:45', '20:15', '20:15 GMT+05:45', '22:30', 0]);
});

test('浏览器地区和偏移在接管期间可读，恢复模式还原全局 API', () => {
  const run = realm();
  assert.equal(run(`
    const savedDate=Date,savedFormatter=Intl.DateTimeFormat;
    const stamp=new Date('2026-12-07T14:30:00Z');
    const getOffset=Date.prototype.getTimezoneOffset;
    const realName=getBrowserTimezone(),east=-getOffset.call(stamp);
    applyRuntimeTimezone('-05:00');
    const hostPreserved=getBrowserTimezone()===realName && getBrowserOffsetMinutes(stamp)===east;
    applyRuntimeTimezone('');
    hostPreserved && Date===savedDate && Intl.DateTimeFormat===savedFormatter && Date.prototype.getTimezoneOffset===getOffset;
  `), true);
});

test('安装 Intl 失败时原子地还原 Date 和已替换的方法', () => {
  const run = realm();
  assert.equal(run(`
    const before=Date;
    const getHours=Date.prototype.getHours;
    const descriptor=Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype,'format');
    Object.defineProperty(Intl.DateTimeFormat.prototype,'format',{...descriptor,configurable:false});
    applyRuntimeTimezone('-05:00')===false && before===Date && Date.prototype.getHours===getHours;
  `), true);
});

test('地区模式按目标时刻解析和显示冬夏日期，并保留纯日期与显式 UTC 的语义', () => {
  const run = realm();
  assert.equal(run("applyRuntimeTimezone('America/New_York')"), true);
  assert.deepEqual(JSON.parse(run(`
    const fields = {hour: '2-digit', minute: '2-digit', hour12: false, timeZoneName: 'short'};
    const formatter = new Intl.DateTimeFormat('en-GB', fields);
    const winter = new Date('2026-01-15 08:00:00');
    const summer = new Date(2026, 6, 15, 8);
    JSON.stringify([
      winter.toISOString(), summer.toISOString(), formatter.format(winter), formatter.format(summer),
      summer.getTimezoneOffset(), summer.toLocaleTimeString('en-GB', fields), formatter.resolvedOptions().timeZone,
      new Date('2026-07-15').toISOString(), new Date('2026-07-15T08:00:00Z').toISOString(),
      new Intl.DateTimeFormat('en-GB', {...fields, timeZone:'UTC'}).format(summer)
    ]);
  `)), ['2026-01-15T13:00:00.000Z', '2026-07-15T12:00:00.000Z', '08:00 GMT-05:00', '08:00 GMT-04:00', 240,
    '08:00 GMT-04:00', 'America/New_York', '2026-07-15T00:00:00.000Z', '2026-07-15T08:00:00.000Z', '12:00 UTC']);
});

test('地区模式顺延不存在的时间、选取较早的重复时间并格式化跨切换区间', () => {
  const run = realm();
  assert.equal(run("applyRuntimeTimezone('America/New_York')"), true);
  assert.deepEqual(JSON.parse(run(`
    const spring = new Date(2026, 2, 8, 2, 30);
    const autumn = new Date('2026-11-01 01:30:00');
    const updated = new Date(2026, 2, 7, 8);
    updated.setDate(8);
    const formatter = new Intl.DateTimeFormat('en-GB', {hour:'2-digit', minute:'2-digit', hour12:false, timeZoneName:'short'});
    const range = formatter.formatRange(autumn, new Date('2026-11-01T06:15:00Z'));
    JSON.stringify([spring.toISOString(), spring.getHours(), autumn.toISOString(), updated.toISOString(), range]);
  `)), ['2026-03-08T07:30:00.000Z', 3, '2026-11-01T05:30:00.000Z', '2026-03-08T12:00:00.000Z', '01:30 GMT-04:00 – 01:15 GMT-05:00']);
});
