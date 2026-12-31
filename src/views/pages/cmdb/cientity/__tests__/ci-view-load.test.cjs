const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { JSDOM } = require('jsdom');
const { parse } = require('vue/compiler-sfc');

const { window } = new JSDOM('<body></body>', { runScripts: 'outside-only' });
window.eval(readFileSync(require.resolve('vue/dist/vue.js'), 'utf8'));
const Vue = window.Vue;
Vue.config.productionTip = false;
Vue.config.devtools = false;
Vue.prototype.$t = key => key;
Vue.prototype.$hasBack = () => false;
Vue.prototype.$addHistoryData = () => {};
Vue.prototype.$utils = { deepClone: structuredClone, isEmpty: value => !value?.length };

// 使用真实页面模板和列表初始化逻辑，替换与请求时序无关的展示组件。
function load(name) {
  const filename = resolve(__dirname, '..', name + '.vue');
  const { script, template } = parse({ source: readFileSync(filename, 'utf8'), filename });
  const code = script.content.replace(/^import .*$/gm, '').replace('export default', 'return');
  const options = window.Function('download', 'COMMERCIAL_MODULES', code)({}, []);
  return { ...options, ...Vue.compile(template.content) };
}

const host = load('ci-view');
const list = load('cientity-list');
const wrapper = { render(h) { return h('div', this.$slots.default); } };
const tick = () => new Promise(done => setImmediate(done));

// 延迟首个列表请求，让模型树在详情返回后、全局属性加载前回显选中项。
async function openView(t) {
  const calls = [];
  let finishSearch;
  const pending = new Promise(done => { finishSearch = done; });
  const record = name => async id => {
    calls.push([name, id]);
    return { Return: [] };
  };
  const ci = {
    async getCiById(id) {
      calls.push(['model', id]);
      return { Status: 'OK', Return: { id: Number(id) } };
    },
    getGlobalAttrByCiId: record('global'),
    getAttrByCiId: record('attr'),
    getRelByCiId: record('rel'),
    getDownwardCiList: record('downward'),
    searchCiAttrRel: record('export')
  };
  const cientity = {
    getIllegalCiEntityCount: record('illegal'),
    searchCiEntity({ ciId }) {
      calls.push(['search', ciId]);
      return ciId === 12 ? pending : Promise.resolve({ Return: { currentPage: 1, tbodyList: [] } });
    }
  };
  Vue.prototype.$api = { cmdb: { ci, cientity, group: { getCurrentUserActiveGroupByCiId: record('group') } } };
  Vue.prototype.$route = { params: { id: '12' }, query: {} };
  let tree;
  const view = new Vue({
    ...host,
    components: {
      TsContain: { render(h) { return h('div', [this.$scopedSlots.sider(), this.$slots.content]); } },
      Tabs: wrapper, TabPane: wrapper, Loading: wrapper,
      ciTypeList: { mounted() { tree = this; }, render: h => h('div') },
      CiEntityList: { ...list, render: h => h('div') }
    }
  }).$mount();
  t.after(() => view.$destroy());
  await tick();
  assert.deepEqual(calls.filter(([name]) => name === 'search'), [['search', 12]]);
  return { view, tree, calls, finish: () => finishSearch({ Return: { currentPage: 9, tbodyList: [] } }) };
}

test('直达模型后树回显同一数字 ID，不重复请求详情或清空模型', async t => {
  const { tree, calls, finish } = await openView(t);
  tree.$emit('click', { id: 12 });
  finish();
  await tick();
  assert.deepEqual(calls.filter(([name]) => ['model', 'search', 'global'].includes(name)),
    [['model', '12'], ['search', 12], ['global', 12]]);
});

test('切换模型后旧列表迟到，不覆盖新分页或重复加载属性', async t => {
  const { tree, view, calls, finish } = await openView(t);
  tree.$emit('click', { id: 13 });
  await tick();
  finish();
  await tick();
  assert.deepEqual(calls.filter(([name]) => name === 'global'), [['global', 13]]);
  assert.equal(view.$refs.CiEntityList.searchParam.currentPage, 1);
});
