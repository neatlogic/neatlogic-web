const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Vue = require('vue');
const { parseComponent } = require('vue/compiler-sfc');
const { transformSync } = require('@babel/core');

const source = fs.readFileSync(path.join(__dirname, '../form-edit.vue'), 'utf8');
const { script, template } = parseComponent(source);
const { code } = transformSync(script.content, {
  babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
});
const component = {};
new Function('exports', 'require', 'BASEURLPREFIX', code)(component, () => ({}), '');
const { data, methods, computed } = component.default;

function editor(setFormActionVersion) {
  const vm = new Vue({ data, methods, computed: { isVersionBusy: computed.isVersionBusy } });
  vm.formUuid = 'form';
  vm.currentVersion.uuid = 'v2';
  vm.activeVersionUuid = 'v1';
  vm.versionList = ['v1', 'v2', 'v3'].map(uuid => ({ uuid, isActive: uuid === 'v1' ? 1 : 0 }));
  vm.$api = { framework: { form: { setFormActionVersion } } };
  vm.$Message = { success() {}, error() {} };
  vm.$t = key => key;
  return vm;
}

// i-switch 先通过 input 更新 v-model，然后触发 on-change。
function toggle(vm, index) {
  const item = vm.versionList[index];
  item.isActive = 1;
  return vm.activeFormVersion(item.uuid);
}

function checkActive(vm, uuid) {
  assert.equal(vm.activeVersionUuid, uuid);
  assert.deepEqual(vm.versionList.filter(item => item.isActive).map(item => item.uuid), [uuid]);
  assert.equal(vm.isVersionBusy, false);
}

test('保存和两个激活入口不再发起工单引用检查', () => {
  assert.match(template.content, /@click\.stop="saveForm\(\)"/);
  assert.match(template.content, /@on-change="activeFormVersion\(item.uuid\)"/);
  assert.match(template.content, /@click="activeFormVersion\(currentVersion.uuid\)"/);
  assert.match(template.content, /<i-switch\s+[^>]*:disabled="isVersionBusy/);
  assert.doesNotMatch(source, /isDependency|updateformflowtip/);
});

test('激活请求未完成时，重复激活、切换目标和保存均被拦截', async() => {
  const calls = [];
  let finish;
  const vm = editor(params => {
    calls.push(params);
    return new Promise(resolve => { finish = resolve; });
  });
  const first = toggle(vm, 1);
  assert.equal(vm.isVersionBusy, true);
  assert.equal(await vm.activeFormVersion('v2'), false);
  assert.equal(await vm.activeFormVersion('v3'), false);
  assert.equal(await vm.saveForm(), false);
  assert.equal(await vm.saveForm('saveother'), false);
  assert.deepEqual(calls, [{ uuid: 'form', versionUuid: 'v2' }]);
  finish({ Status: 'OK' });
  assert.equal(await first, true);
  checkActive(vm, 'v2');
});

for (const failure of ['业务失败', '请求异常']) {
  test(failure + '后开关恢复，允许再次激活', async() => {
    let calls = 0;
    const vm = editor(async() => {
      if (++calls > 1) return { Status: 'OK' };
      if (failure === '请求异常') throw new Error('network');
      return { Status: 'ERROR' };
    });
    assert.equal(await toggle(vm, 1), false);
    checkActive(vm, 'v1');
    assert.equal(await toggle(vm, 1), true);
    checkActive(vm, 'v2');
  });
}

test('未保存修改和已激活版本不发起激活请求', async() => {
  let calls = 0;
  const vm = editor(() => { calls++; });
  vm.showActiveTooltip = true;
  assert.equal(await toggle(vm, 1), false);
  vm.showActiveTooltip = false;
  assert.equal(await vm.activeFormVersion('v1'), false);
  checkActive(vm, 'v1');
  assert.equal(calls, 0);
});

for (const type of ['save', 'saveother']) {
  test(type + ' 请求期间拦截版本开关和重复保存，完成后保留原激活版本', async() => {
    let activations = 0;
    let saves = 0;
    let finish;
    const vm = editor(() => { activations++; });
    vm.valid = () => true;
    vm.$refs.sheet = {
      getFormConfig: () => ({ uuid: 'scene', name: 'Main' }),
      getFormExtendConfig: () => ({})
    };
    vm.$utils = { deepClone: require('lodash').cloneDeep, setUuid: () => 'new-scene' };
    vm.$addWatchData = () => {};
    vm.$route = { query: { uuid: 'form', currentVersionUuid: 'v2' } };
    vm.$router = { replace() {} };
    vm.$api.framework.form.saveForm = () => {
      saves++;
      return new Promise(resolve => { finish = resolve; });
    };
    const saving = vm.saveForm(type === 'saveother' ? type : undefined);
    assert.equal(vm.isVersionBusy, true);
    assert.equal(await toggle(vm, 1), false);
    assert.equal(await vm.saveForm(), false);
    assert.equal(activations, 0);
    assert.equal(saves, 1);
    const target = type === 'saveother' ? 'v4' : 'v2';
    finish({ Status: 'OK', Return: { uuid: 'form', currentVersionUuid: target } });
    assert.equal(await saving, true);
    assert.equal(vm.currentVersion.uuid, target);
    checkActive(vm, 'v1');
  });
}
