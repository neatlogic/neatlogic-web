// 读取真实定义和采集器，替代绘图、翻译和插件加载入口。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformSync } = require('@babel/core');
const src = path.resolve(__dirname, '../../../../../..');
const cache = new Map();

// 仅加载状态、注册表和节点定义，渲染与校验依赖不应在采集时调用。
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const result = {};
  cache.set(file, result);
  const code = transformSync(fs.readFileSync(file, 'utf8'), {
    babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  }).code;
  new Function('require', 'exports', code)(key => {
    if (key.endsWith('component-manager.js')) return {getFlowElementComponent: () => []};
    if (key.endsWith('/init.js')) return {$t: x => x};
    if (!key.endsWith('.js') || /\/base\/|\/util\.js|\/base-state-mixin\.js|iview/.test(key)) return {};
    return load(key.startsWith('@/') ? path.resolve(src, key.slice(2)) : path.resolve(path.dirname(file), key));
  }, result);
  return result;
}

const elements = load(path.resolve(__dirname, '../element/components/index.js')).default;
const {createElementStateFactory} = load(path.resolve(__dirname, '../element/core/ElementStateFactory.js'));
const {conditionPanelStateMixin} = load(path.resolve(__dirname, '../element/state/condition-state.js'));
const editor = load(path.resolve(__dirname, '../flow-editor-state-mixin.js')).default.methods;
const describe = createElementStateFactory(elements);
const base = {id: 'N1', selected: false, name: 'same', sources: ['N2'], targets: ['N3'], fields: new Map([['f', {label: '金额'}]]), ids: new Map([['x', 'N2']])};
const fixtures = {
  start: [{}, d => d.connections.targets[0] === 'N3'],
  end: [{}, d => d.connections.incomingCount === 1],
  process: [{autoComplete: 0, workerPolicyConfig: {defaultWorker: 'hidden'}, notifyPolicyConfig: {policyId: 1}}, d => d.processing.autoComplete === false && d.assignment.hasDefaultWorker && d.notification.configured],
  converge: [{}, d => d.connections.sources[0] === 'N2'],
  condition: [{moveonConfigList: [{type: 'always', targetStepList: ['x']}]}, d => d.rules[0].targets[0] === 'N2' && d.connections.outgoingCount === 1],
  timer: [{attributeUuid: 'f'}, d => d.timer.label === '金额'],
  automatic: [{automaticConfig: {requestConfig: {integrationUuid: 'hidden', body: 'hidden'}}}, d => d.automatic.request.configured],
  autoexec: [{autoexecConfig: {configList: [{password: 'hidden'}]}}, d => d.autoexec.configCount === 1],
  createjob: [{createJobConfig: {failPolicy: 'abort'}, isAllowProcessOnMobile: 0}, d => !d.createJob.mobile && d.createJob.failPolicy === 'abort'],
  event: [{actionConfig: {actionList: [{body: 'hidden'}]}}, d => d.event.actionCount === 1],
  changecreate: [{isNeedContent: 1, commentTemplateId: 'hidden'}, d => d.changeCreate.contentEnabled && d.changeCreate.hasReplyTemplate],
  changehandle: [{linkedChange: 'x'}, d => d.changeHandle.linkedChange === 'N2'],
  cientitysync: [{handlerList: ['f', 'unknown']}, d => d.ciSync.labels[0] === '金额' && d.ciSync.count === 2]
};
test('注册表内每种定义都要覆盖有效和缺失配置', () => {
  assert.deepEqual(elements.map(e => e.handler || e.type).sort(), Object.keys(fixtures).sort());
  for (const element of elements) {
    const key = element.handler || element.type;
    const [config, check] = fixtures[key];
    const context = {...base, type: element.type, handler: key === 'process' ? 'omnipotent' : key};
    const {details} = describe({...context, config});
    assert.ok(check(details), key);
    assert.doesNotMatch(JSON.stringify(details), /hidden|unknown/);
    assert.doesNotMatch(JSON.stringify(describe({...context, config: {}})), /unavailable/);
  }
});

test('插件按键覆盖类型，异常只影响对应块，保留同名节点身份', () => {
  const factory = createElementStateFactory([...elements, {handler: 'plugin', nlPageStateMixins: [
    {key: 'connections', nlPageGetState: () => 1},
    {key: 'id', nlPageGetState: () => 'hidden'},
    {key: 'bad', nlPageGetState: () => { throw Error(); }}
  ]}]);
  const node = factory({...base, type: 'converge', handler: 'plugin'});
  assert.equal(node.id, 'N1');
  assert.deepEqual(node.details, {connections: 1, bad: {unavailable: true}});
  assert.deepEqual(factory({...base, type: 'other', handler: 'other'}).details, {});
});

test('采集已确认条件和回退环，忽略临时线，不使用草稿和校验', () => {
  const rule = {type: 'optional', targetStepList: ['b'], conditionGroupList: [
    {conditionList: [{name: 'f', expression: 'gt', valueList: [0]}, {type: 'custom', expression: 'throw Error()'}], conditionRelList: [{joinType: 'and'}]},
    {conditionList: [{type: 'custom'}, {name: 'password', valueList: ['hidden']}], conditionRelList: [{joinType: 'or'}]}
  ], conditionGroupRelList: [{joinType: 'or'}]};
  const panel = {...conditionPanelStateMixin.methods, nodeConfig: {uuid: 'a'}, ruleModel: true, ruleIndex: 0, moveonConfigList: [rule],
    editRuleConfig: {...structuredClone(rule), uuid: 'different'}, ruleFormData: [{name: 'targetStepList', value: ['b']}, {name: 'type', value: 'optional'}]};
  const nodes = ['a', 'b'].map(id => ({id, getData: () => ({type: 'converge', handler: 'condition', name: 'same'})}));
  const edges = [['a', 'b'], ['b', 'a'], ['b', 'a'], ['b', null]].map(([source, target]) => ({
    getSourceCellId: () => source, getTargetCellId: () => target, getProp: () => 'backward', getData: () => ({name: ''})
  }));
  const graph = {getNodes: () => nodes, getEdges: () => edges, getSelectedCells: () => [nodes[0]]};
  const pageState = {graphId: 'flow', getPanel: () => ({nodeConfig: {uuid: 'a'}, $refs: {nodeSetting: panel}})};
  let snapshot;
  const collect = () => editor.nlPageGetSelfState.call({graph, drawingEdge: edges[2], pageState}, {
    nlPageAddGraph(key, value) { snapshot = value; }
  });
  collect();
  assert.equal(snapshot.pendingChanges, false);
  assert.equal(snapshot.edges.length, 2);
  assert.equal(snapshot.ignoredEdgeCount, 2);
  assert.equal(snapshot.nodes[0].selected, true);
  assert.deepEqual(snapshot.nodes[1].details.rules, []);
  const result = snapshot.nodes[0].details.rules[0];
  assert.deepEqual(result.joins, ['or']);
  assert.deepEqual(result.groups[0].joins, ['and']);
  assert.equal(result.groups[0].conditions[1].script, 'throw Error()');
  assert.equal(result.groups[1].conditions[0].unavailable, true);
  panel.ruleFormData[0].value = ['a'];
  collect();
  assert.equal(snapshot.pendingChanges, true);
  panel.ruleFormData[0].value = ['b'];
  panel.ruleFormData[1].value = 'always';
  collect();
  assert.equal(snapshot.pendingChanges, true);
  panel.ruleFormData[1].value = 'optional';
  panel.editRuleConfig.conditionGroupList[0].conditionList[0].valueList = ['hidden'];
  collect();
  assert.equal(snapshot.pendingChanges, true);
  assert.doesNotMatch(JSON.stringify(snapshot), /hidden/);
  assert.deepEqual(snapshot.nodes[0].details.rules[0].groups[0].conditions[0].values, [0]);
  panel.ruleModel = false;
  const previous = snapshot;
  rule.conditionGroupList[0].conditionList[0].valueList[0] = 5000;
  rule.targetStepList = ['a', 'b'];
  collect();
  assert.deepEqual(previous.nodes[0].details.rules[0].groups[0].conditions[0].values, [0]);
  assert.deepEqual(snapshot.nodes[0].details.rules[0].groups[0].conditions[0].values, [5000]);
  assert.deepEqual(snapshot.nodes[0].details.rules[0].targets, ['N1', 'N2']);
  panel.nodeConfig.uuid = 'b';
  collect();
  assert.deepEqual(snapshot.nodes[0].details.rules, []);
  panel.nodeConfig.uuid = 'a';
  panel.moveonConfigList = [];
  nodes[0].getData = () => ({type: 'converge', handler: 'condition', name: 'same', stepConfig: {moveonConfigList: [rule]}});
  collect();
  assert.deepEqual(snapshot.nodes[0].details.rules, []);
});
