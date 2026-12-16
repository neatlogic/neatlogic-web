// 使用实际自检配置弹窗逻辑，接口替身不写入租户数据。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const escape = require('lodash/escape');
const compiler = require('vue/compiler-sfc');
const filename = path.resolve(__dirname, '../api-manage-selfcheck.vue');
const component = compiler.parseComponent(fs.readFileSync(filename, 'utf8'));
const script = component.script.content.replace(/^import .*;$/gm, '').replace('export default', 'module.exports =');
const context = { module: { exports: {} }, escape };
vm.runInNewContext(script, context, { filename });
const options = context.module.exports;

// 按照 get 接口填充配置，保留实际的参数构建、预览与确认逻辑。
async function openDialog(metadata = {}) {
  const calls = [];
  const apiManage = {
    getSelfCheck: async () => ({ Status: 'OK', Return: { handler: 'Test', version: 2, isActive: 1, configMode: 'CUSTOM', customConfig: { risk: 'READ_ONLY' }, ...metadata } }),
    validateSelfCheck: async params => ({ Status: 'OK', Return: { formConfig: params.formConfig } }),
    saveSelfCheck: async params => { calls.push(params); return { Status: 'OK' }; }
  };
  const state = {
    calls,
    $set(obj, key, value) { obj[key] = value; },
    row: { token: 'test/query' },
    $t: (key, params) => params?.names || key,
    $api: { framework: { apiManage } },
    $utils: { deepClone: structuredClone },
    $Message: { warning() {}, success() {} },
    $refs: { execution: { valid: () => true } },
    $createDialog: dialog => { state.dialog = dialog; },
    $emit: (key, saved) => { state.closed = saved; }
  };
  Object.assign(state, options.data.call(state), options.methods);
  for (const [key, get] of Object.entries(options.computed)) Object.defineProperty(state, key, { get });
  await options.created.call(state);
  return state;
}

test('配置模板可编译，所有页签的中英文资源均可解析', () => {
  const { errors } = compiler.compileTemplate({ source: component.template.content, filename });
  assert.deepEqual(errors, []);
  for (const lang of ['zh', 'en']) {
    for (const [, area, key] of (component.template.content + script).matchAll(/'(page|term|message)\.([^']+)'/g)) {
      const resource = require('../../../../../resources/assets/languages/' + area + '/' + lang + '.json');
      assert.ok(key.split('.').reduce((value, part) => value?.[part], resource), key);
    }
  }
});

test('首次启用需选择风险，禁止无清理实现的自动清理选项', async () => {
  const state = await openDialog({ customConfig: null, isActive: 0 });
  state.config.isActive = 1;
  assert.equal(state.params(), undefined);
  assert.equal(options.computed.risks.call(state).find(item => item.value === 'SELF_CLEANING').disabled, true);
});

test('默认策略按整数提交，切换到外部影响时关闭轮询与清理', async () => {
  const state = await openDialog({ customConfig: { risk: 'READ_ONLY', executionConfig: { pollInterval: '3', maxAttempts: '8' } } });
  const params = state.params();
  assert.equal(params.executionConfig.pollInterval, 3);
  assert.equal(params.executionConfig.maxAttempts, 8);
  assert.equal(params.handler, 'Test');
  assert.equal(params.version, 2);
  assert.equal(params.formConfig, null);
  state.changeRisk('EXTERNAL_EFFECT');
  assert.equal(state.params().executionConfig.pollInterval, 0);
  assert.equal(state.params().executionConfig.maxAttempts, 1);
  assert.equal(state.params().executionConfig.cleanupAtEnd, 0);
});

test('按输入元数据生成模板，校验后回显预览，拒绝损坏的 JSON', async () => {
  const state = await openDialog({ inputSchema: [{ name: 'size', type: 'integer' }, { name: 'status', enumOptions: [1] }] });
  state.customForm = 1;
  await state.validateConfig(true);
  assert.deepEqual(Array.from(state.preview.fields, item => item.type), ['number', 'select']);
  state.formText = '{';
  assert.equal(state.params(), undefined);
  assert.equal(state.tab, 'form');
});

test('停用前确认受影响场景，场景名按文本展示，保存后通知列表刷新', async () => {
  const state = await openDialog({ scenarioList: [{ name: '<b>test</b>' }] });
  state.config.isActive = 0;
  state.customForm = 1;
  state.formText = '{';
  state.confirmSave();
  assert.equal(state.calls.length, 0);
  assert.match(state.dialog.content, /&lt;b&gt;test/);
  state.dialog['on-ok']({});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.calls[0].isActive, 0);
  assert.equal(state.calls[0].statusOnly, true);
  assert.equal(state.calls[0].formConfig, undefined);
  assert.equal(state.closed, true);
});

test('无注解接口首次启用，无需脚本或表单', async () => {
  const state = await openDialog({ isActive: 0, customConfig: null });
  state.config.isActive = 1;
  state.changeRisk('READ_ONLY');
  await state.confirmSave();
  assert.equal(state.calls[0].configMode, 'CUSTOM');
  assert.equal(state.calls[0].statusOnly, undefined);
  assert.equal(state.calls[0].defaultScript, '');
  assert.equal(state.calls[0].formConfig, null);
});

test('自定义配置基于出厂值深拷贝，保留约束和往返切换草稿', async () => {
  const state = await openDialog({
    hasDefaultConfig: true, configMode: 'DEFAULT', customConfig: null,
    defaultConfig: { risk: 'READ_ONLY', defaultScript: 'return true;', stopPollingField: 'done', sensitiveParamPathList: ['token'], executionConfig: { outputs: [{ name: 'id', path: 'response.id' }] } }
  });
  assert.equal(state.params().risk, undefined);
  state.changeMode('CUSTOM');
  state.changeRisk('EXTERNAL_EFFECT');
  state.config.sensitiveParamPathList.push('name');
  state.config.executionConfig.outputs[0].name = 'other';
  state.formText = '{';
  state.changeMode('DEFAULT');
  assert.equal(state.config.executionConfig.outputs[0].name, 'id');
  state.changeMode('CUSTOM');
  assert.equal(state.formText, '{');
  const params = state.params();
  assert.equal(params.executionConfig.outputs[0].name, 'other');
  assert.equal(params.risk, 'READ_ONLY');
  assert.equal(params.stopPollingField, 'done');
  assert.deepEqual(Array.from(params.sensitiveParamPathList), ['token', 'name']);
});

test('恢复出厂配置需要确认且不会提交自定义内容', async () => {
  const state = await openDialog({ hasDefaultConfig: true, defaultConfig: { risk: 'READ_ONLY' } });
  state.changeMode('DEFAULT');
  state.confirmSave();
  assert.match(state.dialog.content, /restoreconfirm/);
  state.dialog['on-ok']({});
  assert.equal(state.calls[0].configMode, 'DEFAULT');
  assert.equal(state.calls[0].defaultScript, undefined);
});

test('仅重新启用保留已有配置，处理器变更时必须重新提交', async () => {
  const state = await openDialog({ isActive: 0 });
  state.config.isActive = 1;
  assert.equal(state.params().statusOnly, true);
  assert.equal(state.params(true).risk, 'READ_ONLY');
  state.metadata.handlerChanged = true;
  assert.equal(state.params().statusOnly, undefined);
  state.metadata.handlerChanged = false;
  state.config.defaultScript = 'return true;';
  assert.equal(state.params().defaultScript, 'return true;');
});
