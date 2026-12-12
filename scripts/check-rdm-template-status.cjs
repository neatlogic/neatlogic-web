// 在 neatlogic-web 下运行 node scripts/check-rdm-template-status.cjs，无需连接租户。
const assert = require('assert').strict;
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');
const Vue = require('vue');
const sfc = require('vue/compiler-sfc');
const project = 'project/edittab/components/';
const template = 'template/edittab/components/';
let nextUuid = 0;

// 编译实际 Vue 2 模板并加载脚本，属性类型配置界面不参与状态测试。
function load(name) {
  const filename = path.join(__dirname, '../src/views/pages/rdm', name + '.vue');
  const component = sfc.parse({ filename, source: fs.readFileSync(filename, 'utf8') });
  const result = sfc.compileTemplate({ filename, source: component.template.content });
  assert.deepEqual(result.errors, [], filename);
  const { code } = babel.transformSync(component.script.content, {
    filename, configFile: false, babelrc: false, plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')]
  });
  const exports = {};
  const localRequire = id => id.includes('attr-config') ? {} : require(id);
  new Function('require', 'exports', code)(localRequire, exports);
  return exports.default;
}

// 保持真实响应式数据和生命周期，替代后端、确认框及通用表单校验。
function create(component, propsData, rdm = {}, framework = {}) {
  const vm = new Vue({
    ...component, propsData,
    beforeCreate() {
      this.$t = key => key;
      this.$api = { rdm, framework };
      this.$utils = { isEmpty: require('lodash/isEmpty'), deepClone: require('lodash/cloneDeep'), setUuid: () => 'new-' + ++nextUuid };
      this.$createDialog = options => { this.confirmation = options; };
      this.$Message = { success() {}, error: message => { this.lastError = message; } };
    }
  });
  vm.$refs.form = { valid: () => true };
  return vm;
}

const table = load(project + 'app-status-edit');
const edit = load(project + 'app-status-edit-dialog');
const flow = load(project + 'app-statusrel-config-dialog');
const ok = value => Promise.resolve({ Status: 'OK', Return: value });

// 仅在模板草稿内维护状态、起止、范围及双向关系，不能读取来源项目。
async function testTemplate() {
  const appType = { appType: 'story' };
  create(load('template/edittab/story/story'), { appType });
  const draft = appType.config;
  assert.deepEqual(Object.keys(draft).sort(), ['attrList', 'statusList', 'statusRelList']);
  const first = { uuid: 'a', name: 'pending', label: '待处理', isStart: 1, id: 88 };
  const second = { uuid: 'b', name: 'doing', label: '处理中', scope: 'original' };
  draft.statusList.push(first, second);
  draft.statusRelList.push({ fromStatusUuid: '0', toStatusUuid: 'a' });
  const vm = create(table, { templateConfig: draft });
  const initial = vm.finalStatusList[0];
  assert(vm.hasRelation(initial, first));
  assert(!vm.validateStatus({ name: 'PENDING' }));
  vm.saveTemplateStatus({ name: 'copy', label: '副本', scope: 'copy' });
  const third = draft.statusList[2];
  assert(third.uuid && !vm.getTargetList(second).includes(third));
  assert(vm.getTargetList(initial).includes(third));
  await vm.moveStatus(second, -1);
  assert.deepEqual(draft.statusList.map(row => [row.name, row.sort]), [['doing', 1], ['pending', 2], ['copy', 3]]);
  await vm.changeStatusType(second, 'start', 1);
  await vm.changeStatusType(first, 'end', 1);
  await vm.changeStatusType(third, 'end', 1);
  assert(!first.isStart && second.isStart && first.isEnd && third.isEnd);
  await vm.toggleStatusRel(true, first, second);
  assert(!vm.validateStatus({ ...first, scope: 'copy' }));
  assert(vm.validateStatus({ ...second, scope: 'copy' }));
  vm.toggleStatusRel(false, first, second);
  vm.confirmation['on-cancel']();
  assert(vm.hasRelation(first, second));
  await vm.confirmation['on-ok']({});
  assert(!vm.hasRelation(first, second));
  await vm.toggleStatusRel(true, second, first);
  assert(!vm.validateStatus({ ...first, scope: 'copy' }));

  const dialog = create(edit, { status: first, validateStatus: vm.validateStatus });
  assert(dialog.formConfig.name.disabled);
  assert.equal(dialog.statusData.scope, 'all');
  dialog.statusData.label = '新标题';
  dialog.close();
  assert.equal(first.label, '待处理');
  dialog.$on('save', vm.saveTemplateStatus);
  await dialog.save();
  assert.equal(vm.getTarget(draft.statusRelList[0]).label, '新标题');
  assert(vm.statusList[1].isEnd);
  vm.deleteStatus(vm.statusList[1]);
  await vm.confirmation['on-ok']({});
  assert.equal(draft.statusRelList.length, 0);
  assert.deepEqual(draft.statusList.map(row => row.sort), [1, 2]);
}

// 属性引用保留唯一标识，过滤停用项，具体项目资源不可作为模板默认值。
async function testRequiredAttrs() {
  const types = ['text', 'user', 'worker', 'iteration', 'catalog', 'file'];
  const attrList = types.map(type => ({ type, name: type, label: type, isActive: 1 }));
  attrList.push({ name: 'off', isActive: 0 });
  const row = { attrName: 'text', attrId: 17, defaultValue: ['原值'] };
  const statusrel = { appId: 12, config: { requiredAttrList: [row], authList: [{}], userList: [{}] } };
  const vm = create(flow, { statusrel, templateConfig: { attrList } });
  assert.equal(vm.attrList.length, types.length);
  const [copy] = vm.config.requiredAttrList;
  copy.defaultValue[0] = '新值';
  assert.equal(row.defaultValue[0], '原值');
  assert(vm.canSetDefault(copy));
  vm.addRequiredAttr();
  const next = vm.config.requiredAttrList[1];
  assert(!vm.availableAttrs(next).includes(attrList[0]));
  for (const type of types.slice(1)) {
    vm.selectAttr(next, type);
    assert(!vm.canSetDefault(next));
    assert(!next.defaultValue);
    next.defaultValue = [10];
  }
  await vm.save();
  assert(!statusrel.config.authList && !statusrel.config.userList);
  assert(!copy.attrId && !next.defaultValue);
  assert.equal(statusrel.config.requiredAttrList[0].defaultValue[0], '新值');
  assert.equal(statusrel.config.requiredAttrList[1].attrName, 'file');
}

// 项目模式使用实际 ID 提交，保留项目独有的授权、处理人和默认值。
async function testProject() {
  const status = { id: 1, name: 'doing', label: '处理中', scope: 'all' };
  const statusrel = { appId: 11, fromStatusId: 0, toStatusId: 1, config: {
    authList: [{ value: 'member' }], userList: [{ value: 'worker' }], requiredAttrList: [{ attrId: 2, defaultValue: [99] }]
  } };
  const calls = [];
  const api = {
    status: {
      getStatusByAppId: () => ok([status]),
      getStatusById: () => ok({ ...status, description: '详情' }),
      getStatusRelByAppId: () => ok([statusrel]),
      saveStatus: data => ok(calls.push(data)),
      saveStatusRelConfig: data => ok(calls.push(data))
    },
    app: { getAppById: () => ok({ attrList: [{ id: 2, name: 'catalog', type: 'catalog' }] }) }
  };
  const vm = create(table, { appId: 11, projectId: 10 }, api);
  const dialog = create(edit, { status, appId: 11, validateStatus: vm.validateStatus }, api);
  const relation = create(flow, { statusrel, projectId: 10 }, api);
  await Vue.nextTick();
  await Vue.nextTick();
  assert(vm.hasRelation(vm.finalStatusList[0], status));
  assert(dialog.formConfig.name.disabled);
  await dialog.save();
  assert.equal(calls[0].description, '详情');
  assert(relation.canSetDefault(relation.config.requiredAttrList[0]));
  await relation.save();
  assert.equal(calls[1].config.authList[0].value, 'member');
  assert.equal(calls[1].config.userList[0].value, 'worker');
  assert.equal(calls[1].config.requiredAttrList[0].attrId, 2);
  assert.equal(calls[1].config.requiredAttrList[0].defaultValue[0], 99);
}

// 项目、模板属性分别按持久化 ID 或草稿 UUID 锁定唯一标识。
function testAttrName() {
  const attr = { uuid: 'a', name: 'text', type: 'text' };
  const api = { project: { listCustomAttrType: () => ok([]), listAppStatAttrType: () => ok([]), getAttrById: () => ok(attr) } };
  const custom = load(template + 'customattr-edit-dialog');
  assert(create(custom, { attrData: attr, attrList: [attr] }, api).formConfig.name.disabled);
  assert(create(load(project + 'customattr-edit-dialog'), { attrId: 7, appId: 11 }, api).formConfig.name.disabled);
  const added = create(custom, { attrData: { name: 'TEXT' }, attrList: [attr] }, api);
  assert(!added.formConfig.name.disabled);
  added.save();
  assert(added.lastError && !added.attrData.uuid);
}

// 模板只修改草稿。停用后禁止改写，重新启用仍使用原策略。
async function testRelStrategy() {
  const editor = load('template/edittab/story/story');
  const relation = load(project + 'rel-strategy-edit');
  const target = { appType: 'testcase' };
  const apps = Vue.observable([target]);
  for (const [type, relType] of [['story', 'relative'], ['testplan', 'extend']]) {
    const appType = { appType: type, config: { statusList: [{ name: 'open' }] } };
    const tab = create(editor, { appType, appTypeList: apps });
    assert.equal(tab.relation.relType, relType);
    const props = { appData: appType, templateAppList: apps, toAppType: 'testcase', relType, label: type };
    const draft = create(relation, props);
    assert.equal(draft.action, 'original');
    draft.changeAction('copy');
    apps.pop();
    draft.changeAction('original');
    assert(!draft.targetApp);
    assert.equal(create(relation, props).action, 'copy');
    apps.push(target);
    draft.changeAction('original');
    assert.equal(appType.config.statusList[0].name, 'open');
    assert.equal(appType.config.relStrategyList.length, 1);
    assert.deepEqual({ ...appType.config.relStrategyList[0] }, { toAppType: 'testcase', relType, action: 'original' });
  }
  assert(!create(editor, { appType: { appType: 'task' } }).relation);

  // 项目仍独立保存，切回原件时清除旧应用 ID 的副本策略。
  const calls = [];
  const appData = { id: 1, config: { keep: true, relStrategyList: [{ toAppId: 2, relType: 'relative', action: 'copy' }] } };
  const parent = new Vue({ provide: { getProjectApp: () => ({ id: 2 }) } });
  const vm = create({ ...relation, parent },
    { appData, relType: 'relative', toAppType: 'testcase', label: 'story' },
    { app: { saveAppConfig: data => ok(calls.push(data)) } });
  assert.equal(vm.action, 'copy');
  vm.changeAction('original');
  assert.equal(calls.length, 0);
  assert.equal(appData.config.relStrategyList.length, 1);
  await vm.save();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].config.relStrategyList.length, 0);
  assert.equal(calls[0].config.keep, true);
}

// 通知仅在用户改动时写草稿，保留策略来源，模板应用引用属性名，项目应用引用属性 UUID。
async function testNotify() {
  const editor = load(project + 'notify-policy-setting');
  load('template/edittab/iteration/iteration');
  const metadata = { handler: 'story', defaultPolicyId: 10 };
  const detail = { config: {
    triggerList: [{ trigger: 'created' }], paramList: [{ name: 'customer', type: 'custom' }]
  } };
  const framework = { tactics: { editNotify: ({ id }) => ok(id === 99 ? null : detail) } };
  const api = { projecttemplate: { getNotifyPolicyConfig: ({ targetType, appType }) => {
    assert.equal(appType, targetType === 'app' ? 'story' : undefined);
    return ok(metadata);
  } } };
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const target = Vue.observable({ appType: 'story', config: {
    relStrategyList: [{ action: 'copy' }],
    attrList: [{ name: 'customerName', uuid: 'local', isActive: 1 }, { name: 'skip', isActive: 0 }, { name: 'private', isPrivate: 1, isActive: 1 }]
  } });
  const props = { targetType: 'app', templateTarget: target };
  const vm = create(editor, props, api, framework);
  await tick();
  assert.equal(target.config.notifyPolicyConfig, undefined);
  assert.equal(vm.customAttrList.length, 1);
  vm.updateTrigger({ trigger: 'created', enabled: 0 });
  vm.updateMapping({ name: 'customer', mappingValue: 'customerName' });
  const draft = target.config.notifyPolicyConfig;
  assert.equal(draft.policyId, null);
  assert.equal(draft.isCustom, 0);
  assert.equal(draft.paramMappingList[0].value, 'customerName');
  assert.equal(draft.paramMappingList[0].type, 'attr');
  assert.equal(draft.excludeTriggerList[0], 'created');
  assert.equal(target.config.relStrategyList[0].action, 'copy');
  vm.changePolicySource(1);
  vm.confirmation['on-cancel']();
  assert.equal(target.config.notifyPolicyConfig, draft);
  target.config.attrList[0].isActive = 0;
  const reopened = create(editor, props, api, framework);
  await tick();
  assert.equal(reopened.triggerList[0].enabled, 0);
  assert.equal(reopened.invalidMappings[0].value, 'customerName');
  reopened.clearMapping('customer');
  assert.equal(target.config.notifyPolicyConfig.paramMappingList.length, 0);
  const template = Vue.observable({});
  const projectTab = create(editor, { targetType: 'project', templateTarget: template }, api, framework);
  await tick();
  projectTab.changePolicySource(1);
  projectTab.changePolicy(99);
  await tick();
  assert(projectTab.isPolicyInvalid);
  projectTab.changePolicy(12);
  await tick();
  projectTab.updateMapping({ name: 'customer', mappingValue: 'ACME' });
  assert.equal(template.config.notifyPolicyConfig.policyId, 12);
  assert.equal(template.config.notifyPolicyConfig.paramMappingList[0].type, 'constant');
  assert.equal(template.config.notifyPolicyConfig.paramMappingList[0].value, 'ACME');
  const calls = [];
  const projectTabApi = { app: {
    searchAppAttr: () => ok([{ isPrivate: 0, uuid: 'project-uuid', name: 'customerName' }]),
    getNotifyPolicyConfig: () => ok(metadata),
    saveNotifyPolicyConfig: data => ok(calls.push(data))
  } };
  const projectApp = create(editor, { targetType: 'app', targetId: 15 }, projectTabApi, framework);
  await tick();
  projectApp.customParamList[0].mappingValue = projectApp.customAttrList[0].uuid;
  projectApp.save();
  await tick();
  assert.equal(calls[0].targetId, 15);
  assert.equal(calls[0].paramMappingList[0].value, 'project-uuid');
}

// 生命周期中任何未模拟的异步请求或异常都必须使回归失败。
Vue.config.errorHandler = error => { console.error(error); process.exitCode = 1; };
async function main() {
  load('template/template-edit');
  load(template + 'attr-edit');
  await testTemplate();
  await testRequiredAttrs();
  await testProject();
  await testRelStrategy();
  await testNotify();
  testAttrName();
  if (!process.exitCode) console.log('RDM 模板和项目状态、流转、属性标识、关联及通知设置测试通过');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
