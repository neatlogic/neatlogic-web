const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { JSDOM } = require('jsdom');
const { compileTemplate } = require('vue/compiler-sfc');

const dom = new JSDOM('<body></body>', {runScripts: 'outside-only', url: 'http://localhost'});
const { window } = dom;
window.BASEURLPREFIX = '';
for (const file of ['vue/dist/vue.js', 'neatlogic-ui/dist/neatlogic-ui.umd.min.js', 'dompurify/dist/purify.min.js']) {
  const path = file.startsWith('dompurify') ? resolve(require.resolve('dompurify'), '../purify.min.js') : require.resolve(file);
  window.eval(readFileSync(path, 'utf8'));
}
const Vue = window.Vue;
Vue.config.productionTip = false;
Vue.config.devtools = false;
Vue.prototype.$t = key => key;
Vue.prototype.$utils = {isEmpty: value => !value?.length, jumpTo() {}};
Vue.directive('dompurify-html', (el, binding) => { el.innerHTML = window.DOMPurify.sanitize(binding.value); });
const tick = () => new Promise(resolve => setImmediate(resolve));
const folder = resolve(__dirname, '../detail/logcomponents');

// 编译真实模板，替换业务请求和与日志无关的 AI 选区服务。
function component(name, children = {}, bindings = {}) {
  const source = readFileSync(resolve(folder, name + '.vue'), 'utf8');
  const script = source.split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm, '').replace('export default', 'return');
  const imports = {download: {}, ImportComponent: {autoexecLogAiSelection: children.LogAiSelection}, ...bindings};
  const options = window.Function(...Object.keys(imports), script)(...Object.values(imports));
  options.components = {...options.components, ...children};
  // 日志行使用函数式模板，按实际 props 和 data 渲染。
  if (source.includes('<template functional>')) {
    const template = source.split('<template functional>')[1].split('</template>')[0];
    const {code} = compileTemplate({source: template, filename: name + '.vue', isFunctional: true, isProduction: true});
    options.functional = true;
    options.render = window.Function(code + '\nreturn render;')();
  }
  if (source.includes('<template>')) Object.assign(options, Vue.compile(source.slice(source.indexOf('<template>') + 10, source.lastIndexOf('</template>'))));
  return options;
}
const Waitinput = component('waitinput');
const ai = {render: h => h('span'), methods: {hideToolbar() {}}};
const LogViewer = component('log-viewer', {}, {LogRow: component('log-row')});
const NodeLog = component('node-log', {Waitinput, LogAiSelection: ai}, {LogViewer});

test('空页轮询保持静态等待提示，首行到达后才跟随日志滚动', async t => {
  const pages = [[], [], [{time: '11:43:34', content: '首行日志'}]];
  const loadLog = async () => ({Return: {lineList: pages.shift(), isRefresh: Number(pages.length > 0)}});
  const app = new Vue({render: h => h(LogViewer, {props: {loadLog}})}).$mount();
  t.after(() => app.$destroy());
  const view = app.$children[0];
  const scroll = t.mock.method(view, 'scrollToBottom', () => {});
  await tick();
  const waiting = app.$el.querySelector('.isLoading');
  assert.ok(waiting);
  assert.equal(waiting.querySelector('.loading'), null);
  await view.getContent();
  assert.equal(app.$el.querySelector('.isLoading'), waiting);
  assert.equal(scroll.mock.callCount(), 0);
  await view.getContent();
  assert.equal(app.$el.querySelector('.isLoading'), null);
  assert.match(app.$el.textContent, /首行日志/);
  assert.equal(scroll.mock.callCount(), 1);
});

for (const intermediateStates of [[], ['running']]) {
  const transition = ['pending', ...intermediateStates, 'waitInput'].join(' → ');
  test(`单阶段重跑后日志随 Runner 状态更新（${transition}）`, async t => {
    const timers = new Map();
    const nativeTimeout = window.setTimeout.bind(window);
    t.mock.method(window, 'setTimeout', (callback, delay, ...args) => {
      const id = nativeTimeout(callback, delay, ...args);
      timers.set(id, callback);
      return id;
    });
    const runTimer = async id => {
      assert.ok(timers.has(id), '当前组件已安排下一次轮询');
      window.clearTimeout(id);
      const callback = timers.get(id);
      timers.delete(id);
      await callback();
      await tick();
    };
    const refires = [], tail = [], submissions = [];
    let status = 'succeed';
    Vue.prototype.$Message = {success() {}};
    Vue.prototype.$api = {autoexec: {job: {
      refirePhaseJob: async params => {
        refires.push({...params});
        status = 'pending';
        return {Status: 'OK'};
      },
      getRunnerByPhase: async () => ({Return: {id: 31, status, warnCount: 0, runnerVo: {name: 'runner'}}}),
      getJobEncodeList: async () => ({Return: []}),
      getNodeLog: async params => {
        tail.push({...params});
        const waiting = status === 'waitInput';
        return {Return: {
          startPos: 0,
          endPos: status === 'succeed' ? 420 : waiting ? 400 : 20,
          isRefresh: Number(status !== 'succeed'),
          lineList: [{time: '10:00:00', content: status === 'succeed' ? '执行完成' : waiting ? '等待输入日志' : '执行中'}],
          interact: waiting ? {opType: 'button', message: '请确认', options: ['commit']} : null
        }};
      },
      exectWaitInput: async params => {
        submissions.push({...params});
        status = 'succeed';
        return {Status: 'OK'};
      }
    }}};
    const RefirePhaseDialog = component('../jobDetail/refire-phase-dialog', {
      TsDialog: {render(h) { return h('div', this.$scopedSlots.footer()); }},
      TsFormRadio: {render(h) { return h('div'); }}
    });
    // 保留阶段和日志的实际交互，简化节点详情内与日志无关的页签。
    const NodeDetail = {
      props: ['jobData', 'phaseData', 'runnerData', 'nodeData'],
      render(h) {
        return h('div', [
          h('button', {class: 'refire-phase', on: {click: () => this.$emit('runnerAction', 'refire')}}, '重跑'),
          h(NodeLog, {ref: 'log', props: this.$props, on: {refresh: () => this.$emit('runnerAction', 'refresh')}})
        ]);
      }
    };
    const RunnerContent = component('../jobDetail/phase/runner-content', {
      NodeDetail,
      RefirePhaseDialog,
      Poptip: {render(h) { return h('span', this.$slots.default); }}
    });
    const app = new Vue({
      data: () => ({refreshCount: 0}),
      render(h) {
        return h(RunnerContent, {
          key: this.refreshCount,
          ref: 'phase',
          props: {jobData: {id: 11, isCanExecute: true}, phaseData: {id: 21, name: 'interact', status: 'completed'}},
          on: {refresh: () => { this.refreshCount++; }}
        });
      }
    }).$mount();
    t.after(() => app.$destroy());
    const phase = () => app.$refs.phase;
    const viewer = () => phase().$children.find(child => child.$refs.log).$refs.log.$refs.viewer;
    const waitButton = () => app.$el.querySelector('.codeContain .action-group button');

    await tick();
    const originalPhase = phase();
    const originalTailCount = tail.length;
    app.$el.querySelector('.refire-phase').click();
    await tick();
    [...app.$el.querySelectorAll('button')].find(button => button.textContent.trim() === 'page.confirm').click();
    await tick();
    assert.deepEqual(refires, [{phaseId: 21, type: 'refireAll'}]);
    assert.equal(app.refreshCount, 1);
    assert.notEqual(phase(), originalPhase);
    assert.equal(phase().nodeData.status, 'pending');
    assert.equal(tail.length, originalTailCount);

    const rerunPhase = phase();
    const rerunViewer = viewer();
    for (const returnedStatus of [...intermediateStates, 'waitInput']) {
      status = returnedStatus;
      await runTimer(rerunPhase.timmer);
      await runTimer(rerunViewer.timer);
    }
    assert.equal(phase(), rerunPhase);
    assert.equal(viewer(), rerunViewer);
    assert.deepEqual(tail.slice(originalTailCount).map(p => [p.status, p.direction, p.logPos]),
      intermediateStates.length ? [['running', 'down', -1], ['waitInput', 'down', 20]] : [['waitInput', 'down', -1]]);
    assert.match(app.$el.textContent, /等待输入日志/);
    assert.match(app.$el.textContent, /请确认/);
    const beforeSubmit = tail.length;
    waitButton().click();
    await tick();
    assert.deepEqual(submissions, [{option: 'commit', jobId: 11, jobPhaseId: 21, nodeId: 31, resourceId: null, sqlName: null}]);
    assert.deepEqual([tail[beforeSubmit].direction, tail[beforeSubmit].logPos], ['down', 400]);
    assert.equal(app.refreshCount, 2);
    assert.match(app.$el.textContent, /执行完成/);
    assert.equal(waitButton(), null);
  });
}

test('长日志等待输入按角色展示，双击只提交一次，失败可重试，成功续读并刷新父级', async t => {
  const role = Vue.observable({allowed: false});
  Vue.prototype.$AuthUtils = {hasRole: () => role.allowed};
  const node = Vue.observable({id: 31, status: 'waitInput', resourceId: 41, sqlFile: 'one.sql'});
  const interact = Vue.observable({message: '选择操作', opType: 'button', options: ['commit', 'cancel'], role: null});
  const job = Vue.observable({id: 11, isCanExecute: true});
  const calls = [], submissions = [];
  let finish, refresh = 0;
  const lines = Array.from({length: 80}, (_, i) => ({time: '10:00:00', content: i ? '行 ' + i : '<button>正文</button>'}));
  Vue.prototype.$api = {autoexec: {job: {
    getJobEncodeList: async () => ({Return: []}),
    getNodeLog: async params => {
      calls.push(params);
      return {Return: {lineList: calls.length === 1 ? lines : [{time: '10:01:00', content: '完成'}],
        startPos: 0, endPos: calls.length === 1 ? 400 : 420, isRefresh: Number(node.status === 'waitInput'), interact}};
    },
    exectWaitInput: params => { submissions.push(params); return new Promise(resolve => { finish = resolve; }); }
  }}};
  const app = new Vue({render: h => h(NodeLog, {props: {jobData: job, nodeData: node, phaseData: {id: 21}},
    on: {refresh: () => { refresh++; }}})}).$mount();
  window.document.body.appendChild(app.$el);
  t.after(() => { app.$destroy(); app.$el.remove(); });
  await tick();
  const buttons = () => [...app.$el.querySelectorAll('.codeContain .action-group button')];
  assert.equal(app.$el.querySelectorAll('.content-grid').length, 80);
  assert.equal(app.$el.querySelector('.content button').textContent, '正文');
  assert.match(app.$el.textContent, /选择操作/);
  assert.deepEqual(buttons().map(b => b.textContent.trim()), ['commit', 'cancel']);
  assert.match(buttons()[0].className, /btn-error/);
  job.isCanExecute = false;
  await tick();
  assert.equal(buttons().length, 0);
  interact.role = 'operator';
  await tick();
  assert.equal(buttons().length, 0);
  role.allowed = true;
  await tick();
  buttons()[0].click();
  buttons()[1].click();
  await tick();
  assert.equal(submissions.length, 1);
  assert.ok(buttons().every(b => b.disabled));
  assert.ok(buttons()[0].querySelector('.ivu-load-loop'));
  assert.equal(buttons()[1].querySelector('.ivu-load-loop'), null);
  finish({Status: 'ERROR'});
  await tick();
  assert.ok(buttons().every(b => !b.disabled));
  assert.equal(refresh, 0);
  buttons()[1].click();
  await tick();
  assert.deepEqual({...submissions[1]}, {option: 'cancel', jobId: 11, jobPhaseId: 21, nodeId: 31, resourceId: 41, sqlName: 'one.sql'});
  finish({Status: 'OK'});
  await tick();
  assert.equal(refresh, 1);
  node.status = 'succeed';
  await tick();
  assert.deepEqual(calls.map(p => [p.direction, p.logPos]), [['down', -1], ['down', 400]]);
  assert.equal(app.$el.querySelectorAll('.content-grid').length, 81);
  assert.equal(buttons().length, 0);
});

test('节点、作业控制台和 SQL 阶段保留各自的接口、刷新间隔和终态补读', async t => {
  const timers = new Map();
  const nativeTimeout = window.setTimeout.bind(window);
  t.mock.method(window, 'setTimeout', (callback, delay, ...args) => {
    const id = nativeTimeout(callback, delay, ...args);
    timers.set(id, {delay, callback});
    return id;
  });
  const jobData = {id: 11, status: 'running'}, phaseData = {id: 21, status: 'running'};
  const nodeData = {id: 31, resourceId: 41, sqlFile: 'demo.sql', status: 'running'};
  for (const [name, api, scope, delay, terminalReads] of [
    ['node-log', 'getNodeLog', {jobPhaseId: 21, resourceId: 41, nodeId: 31, sqlName: 'demo.sql', encoding: 'UTF-8'}, 1500, 3],
    ['job-log', 'getJobLog', {jobId: 11, runnerId: 51}, 5000, 0],
    ['sql-log', 'getNodeLog', {jobPhaseId: 21}, 1500, 0]
  ]) {
    const calls = [];
    let running = 1;
    Vue.prototype.$api = {autoexec: {job: {
      getJobEncodeList: async () => ({Return: []}),
      [api]: async params => {
        calls.push({...params});
        const first = calls.length === 1;
        const up = params.direction === 'up';
        return {Return: {startPos: first ? 8 : up ? 0 : 16, endPos: up ? 8 : 16, isRefresh: running,
          lineList: first || up ? [{time: '10:00:00', content: first ? 'new' : 'old', anchor: 'a/b'}] : []}};
      }
    }}};
    const options = name === 'node-log' ? NodeLog : component(name, {}, {NodeLog});
    const app = new Vue({render: h => h(options, {props: {jobData, phaseData, nodeData, runnerData: {id: 51}}})}).$mount();
    try {
      await tick();
      const view = app.$children[0].$refs.viewer;
      assert.deepEqual(calls[0], {...scope, status: 'running', direction: 'down', logPos: -1});
      assert.equal(timers.get(view.timer).delay, delay);
      await view.getContent('up', view.startPos);
      assert.equal(calls[1].logPos, 8);
      assert.deepEqual(Array.from(view.logContentList, line => line.content), ['old', 'new']);
      assert.ok(app.$el.querySelector('.content_a_b'));
      running = 0;
      await view.getContent('down', view.endPos);
      for (let n = 0; n < terminalReads; n++) {
        const timer = timers.get(view.timer);
        assert.equal(timer.delay, 2000);
        await timer.callback();
      }
      assert.equal(view.timer, null);
      assert.equal(calls.length, 3 + terminalReads);
    } finally {
      app.$destroy();
    }
  }
});

test('SQL 源文件首次加载和切换编码各读一次，复制编辑器内的完整文本', async t => {
  const requests = [], copies = [];
  let encodes = 0;
  Vue.prototype.$utils.copyText = (_, text) => copies.push(text);
  Vue.prototype.$api = {autoexec: {job: {
    getJobEncodeList: async () => { encodes++; return {Return: ['UTF-8', 'GBK']}; },
    getSqlCode: async params => {
      requests.push({...params});
      return {Return: {lineList: [{content: 'select 1;'}, {content: params.encoding}]}};
    }
  }}};
  const SqlContent = component('sql-content', {TsCodemirror: {props: ['value'], template: '<pre>{{value}}</pre>'}, LogAiSelection: ai});
  const app = new Vue({render: h => h(SqlContent, {props: {phaseData: {id: 12}, nodeData: {id: 23, resourceId: 34, sqlFile: 'demo.sql'}}})}).$mount();
  t.after(() => app.$destroy());
  await tick();
  assert.equal(encodes, 1);
  assert.equal(app.$el.querySelector('pre').textContent, 'select 1;\nUTF-8\n');
  app.$children[0].changeEncoding('GBK');
  await tick();
  assert.deepEqual(requests.map(p => p.encoding), ['UTF-8', 'GBK']);
  app.$el.querySelector('.tsfont-copy').click();
  assert.deepEqual(copies, ['select 1;\nGBK\n']);
  assert.equal(app.$children[0].downloadConfig.params.sqlName, 'demo.sql');
});

test('直接执行正文按纯文本展示和复制按钮标记', async t => {
  const copies = [];
  Vue.prototype.$utils.copyText = (_, text) => copies.push(text);
  const line = {time:'10:00:00', content:'<button>正文</button>'};
  const loadLog = async () => ({Return:{lineList:[line], startPos:0, endPos:42, isRefresh:0}});
  const app = new Vue({render: h => h(LogViewer, {props: {loadLog}})}).$mount();
  t.after(() => app.$destroy());
  await tick();
  assert.equal(app.$el.querySelector('.content button'), null);
  assert.equal(app.$el.querySelector('.content').textContent, line.content);
  app.$el.querySelector('.tsfont-copy').click();
  assert.deepEqual(copies, ['10:00:00 <button>正文</button>']);
});

test('按钮提交与下读重叠时先接收在途页，再从新游标补读一次', async t => {
  const calls = [];
  let resolveRead;
  const page = (startPos, endPos, isRefresh) => ({Return:{startPos, endPos, isRefresh,
    lineList:[{time:'10:00:00', content:String(endPos)}]}});
  const loadLog = async ({logPos}) => {
    calls.push(logPos);
    if (calls.length === 1) return page(0, 100, 1);
    if (calls.length === 2) return new Promise(resolve => { resolveRead = resolve; });
    return page(200, 300, 0);
  };
  const app = new Vue({render: h => h(LogViewer, {props: {loadLog}})}).$mount();
  t.after(() => app.$destroy());
  await tick();
  const view = app.$children[0];
  const inFlight = view.getContent('down', view.endPos);
  view.refresh();
  resolveRead(page(100, 200, 1));
  await inFlight;
  await tick();
  assert.deepEqual(calls, [-1, 100, 200]);
  assert.deepEqual(Array.from(view.logContentList, l => l.content), ['100', '200', '300']);
  assert.equal(view.timer, null);
});

test('节点编码切换忽略旧页，下载参数和 AI 选区仍使用当前节点', async t => {
  const requests = [], selections = [];
  const assistant = {render: h => h('span'), methods: {
    handleSelection(container, context) { selections.push({container, context}); },
    hideToolbar() {}
  }};
  const options = component('node-log', {Waitinput, LogAiSelection: assistant}, {LogViewer});
  let resolveOld;
  Vue.prototype.$api = {autoexec: {job: {
    getJobEncodeList: async () => ({Return: ['UTF-8', 'GBK']}),
    getNodeLog: async params => {
      requests.push({...params});
      if (params.encoding === 'UTF-8') return new Promise(resolve => { resolveOld = resolve; });
      return {Return: {lineList:[{time:'10:00:00', content:'新编码'}], startPos:0, endPos:12, isRefresh:0}};
    }
  }}};
  const props = {jobData:{id:1}, phaseData:{id:2}, nodeData:{id:3, resourceId:4, status:'running'}, runnerData:{id:5}};
  const app = new Vue({render: h => h(options, {props})}).$mount();
  t.after(() => app.$destroy());
  await tick();
  const node = app.$children[0];
  node.changeEncoding('GBK');
  await tick();
  resolveOld({Return:{lineList:[{time:'10:00:00', content:'旧编码'}], startPos:0, endPos:12, isRefresh:1}});
  await tick();
  const view = node.$refs.viewer;
  assert.deepEqual(requests.map(p => [p.encoding, p.logPos]), [['UTF-8', -1], ['GBK', -1]]);
  assert.deepEqual(Array.from(view.logContentList, l => l.content), ['新编码']);
  assert.deepEqual({...node.downloadConfig.params}, {jobPhaseId:2, nodeId:3, resourceId:4, runnerId:5, sqlName:undefined});
  view.$refs.viewport.dispatchEvent(new window.MouseEvent('mouseup'));
  assert.equal(selections[0].container, view.$refs.codeContent);
  assert.equal(selections[0].context.jobId, 1);
  assert.equal(selections[0].context.nodeId, 3);
});

test('下读期间排队上翻，上翻失败后从最新末尾游标继续轮询', async t => {
  const requests = [];
  let finishDown;
  const loadLog = async ({direction, logPos}) => {
    requests.push([direction, logPos]);
    if (direction === 'up') throw new Error('历史不可用');
    if (requests.length === 2) return new Promise(resolve => { finishDown = resolve; });
    return {Return: {lineList: [{content: '正文'}], startPos: 20, endPos: 60, isRefresh: 1}};
  };
  const timers = new Map();
  const setTimeout = window.setTimeout.bind(window);
  t.mock.method(window, 'setTimeout', (callback, delay) => {
    const id = setTimeout(callback, delay);
    timers.set(id, callback);
    return id;
  });
  const app = new Vue({render: h => h(LogViewer, {props: {loadLog}})}).$mount();
  t.after(() => app.$destroy());
  await tick();
  const view = app.$children[0];
  const down = view.getContent('down', view.endPos);
  view.onScroll();
  finishDown({Return: {lineList: [{content: '续写'}], startPos: 60, endPos: 80, isRefresh: 1}});
  await down;
  await tick();
  assert.deepEqual(requests, [['down', -1], ['down', 60], ['up', 20]]);
  assert.equal(view.loadingHistory, false);
  assert.equal(view.retryLog.message, '历史不可用');
  window.clearTimeout(view.timer);
  await timers.get(view.timer)();
  assert.deepEqual(requests.at(-1), ['down', 80]);
  assert.equal(view.retryLog.direction, 'up');
});
