const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { transformSync } = require('@babel/core');
const { parseComponent } = require('vue/compiler-sfc');
const { JSDOM } = require('jsdom');
const ExcelJS = require('exceljs');
const { cloneDeep, isEqual, isPlainObject } = require('lodash');

const dom = new JSDOM('<html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
const Vue = require('vue/dist/vue.common.js');
Vue.config.productionTip = false;
Vue.config.devtools = false;
const folder = path.resolve(__dirname, '../form/component/formtableinputer');
const read = filename => fs.readFileSync(filename, 'utf8');
const locales = { term: require('../../../assets/languages/term/zh.json'), page: require('../../../assets/languages/page/zh.json') };
Vue.prototype.$t = (key, args = {}) => key.split('.').reduce((a, k) => a[k], locales).replace(/\{(\w+)\}/g, (_, k) => args[k]);

// 使用实际导入、联动过滤和弹窗代码，仅隔离导出、布局指令和页面状态收集。
function load(filename) {
  const source = read(filename);
  const sfc = filename.endsWith('.vue') && parseComponent(source);
  const { code } = transformSync(sfc ? sfc.script.content : source, {
    babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  });
  const exports = {};
  const resolve = name => {
    if (name === 'exceljs') return ExcelJS;
    if (name.startsWith('.') && name.endsWith('.js')) return load(path.resolve(path.dirname(filename), name));
    return {};
  };
  new Function('exports', 'require', 'MATRIX_COLUMN_DATA_SEARCH_FORBATCH_INPUT_PARAM_SEARCH_PARAM_LIST_SIZE',
    'MATRIX_COLUMN_DATA_SEARCH_FORBATCH_REQUEST_CONCURRENCY', code)(exports, resolve, 50, 1);
  if (sfc) exports.default.template = sfc.template.content;
  return exports;
}

const mixin = load(path.join(folder, 'table-import-export-mixin.js')).default;
const dialog = load(path.join(folder, 'table-import-unmatched-dialog.vue')).default;
const tsDialog = load(path.resolve(__dirname, '../../TsDialog/TsDialog.vue')).default;
tsDialog.components.Button = { template: '<button><slot /></button>' };
Vue.component('TsDialog', tsDialog);
const template = parseComponent(read(path.join(folder, 'index.vue'))).template.content;
const confirmation = template.match(/<TableImportUnmatchedDialog[\s\S]*?\/>/)[0];

function matrix(key, overrides = {}) {
  return { uuid: key + 'Id', key, label: key + '列', handler: 'formselect',
    config: { dataSource: 'matrix', matrixUuid: 'm', mapping: { text: 't', value: 'v' }, isMultiple: true, ...overrides } };
}
async function excel(rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('sheet1').addRows(rows);
  return workbook.xlsx.writeBuffer();
}
const option = text => ({ text, value: 'id-' + text });
function response(params, accepts = () => true) {
  return { Status: 'OK', Return: { tbodyList: params.map(p => ({ dataList: p.defaultValue.filter(accepts).map(option) })) } };
}

function fixture(columns, lookup = response) {
  const batches = [];
  const warnings = [];
  const vm = new Vue({
    components: { TableImportUnmatchedDialog: dialog },
    mixins: [mixin],
    data: () => ({
      config: { dataConfig: columns },
      theadList: columns.map(c => ({ key: c.uuid, enName: c.key })),
      tbodyList: [{ uuid: 'old', keep: true, aId: [option('old')] }, { uuid: 'tail' }]
    }),
    template: '<div>' + confirmation + '</div>'
  });
  vm.$utils = {
    isSame: isEqual, deepClone: cloneDeep, setUuid: () => 'new',
    isEmpty: v => v == null || v === '' || (Array.isArray(v) && !v.length) || (isPlainObject(v) && !Object.keys(v).length)
  };
  vm.$Notice = { warning: message => warnings.push(message) };
  vm.$api = { framework: {
    form: { searchMatrixColumnData: async({ searchParamList }) => {
      batches.push(searchParamList);
      return lookup(searchParamList);
    } },
    matrix: { getMatrixDataForSelect: async() => ({ Status: 'OK', Return: { dataList: [option('ok')] } }) }
  } };
  vm.$mount();
  const run = file => vm._handleExcelImportData({ file, extraList: columns, tbodyList: vm.tbodyList });
  return { vm, run, batches, warnings };
}

async function waitForDialog(vm, pending) {
  await Promise.race([
    pending.then(() => assert.fail('没有等待用户确认')),
    new Promise(resolve => {
      const stop = vm.$watch('matrixImportConfirmation', () => { stop(); resolve(); });
    })
  ]);
  await Vue.nextTick();
}

test('相同矩阵列跨行去重，保留重复输入和顺序，不同字段映射独立，并发乱序仍能准确回填', async() => {
  const cols = [matrix('a'), matrix('b'), matrix('c', { mapping: { text: 'name', value: 'v' }, isMultiple: false })];
  const { vm, run, batches } = fixture(cols, async params => {
    const res = response(params);
    if (params[0].textField === 't') await new Promise(resolve => setTimeout(resolve, 10));
    else res.Return.tbodyList[0].dataList[0].value = 'different';
    return res;
  });
  vm.matrixSearchParamBatchSize = 1;
  vm.matrixSearchRequestConcurrency = 2;
  const file = await excel([['[a]A', 'b', 'c'], ['x,x,y', 'x,y', 'x,y'], ['x,x,y', 'x,y', 'x,y']]);
  await run(file);
  assert.equal(batches.length, 2);
  assert.equal(vm.tbodyList[0].cId.value, 'different');
  assert.deepEqual(vm.tbodyList[0].aId.map(x => x.text), ['x', 'x', 'y']);
  vm.tbodyList[0].aId[0].text = 'changed';
  assert.equal(vm.tbodyList[0].aId[1].text, 'x');
  assert.equal(vm.tbodyList[1].aId[0].text, 'x');
  assert.equal(vm.tbodyList[0].bId[0].text, 'x');
  await run(file);
  assert.equal(batches.length, 4);
  vm.$destroy();
});

test('混填时同名直传项不能掩盖未匹配文本，按原表行列显示完整原文，取消和关闭均保留原数据', async() => {
  const { vm, run, batches } = fixture([matrix('a'), matrix('b')], params => response(params, () => false));
  const file = await excel([['b', 'a'], ['x,x(1),x', ' <b> '], ['x,x(1),x', ' <b> ']]);
  const original = vm.tbodyList;
  const snapshot = JSON.stringify(original);
  for (const selector of ['.tsmodal-footer button', '.tsfont-close']) {
    const pending = run(file);
    await waitForDialog(vm, pending);
    assert.equal(vm.tbodyList, original);
    assert.equal(batches.at(-1).length, 2);
    const rows = Array.from(vm.$el.querySelectorAll('tbody tr'), tr => Array.from(tr.cells, td => td.textContent));
    assert.deepEqual(rows, ['2', '3'].flatMap(row => [[row, 'b列', 'x'], [row, 'b列', 'x'], [row, 'a列', ' <b> ']]));
    assert.match(vm.$el.textContent, /2 行共 6 个值/);
    assert.equal(vm.$el.querySelector('tbody b'), null);
    vm.$el.querySelector(selector).click();
    await pending;
    assert.equal(vm.tbodyList, original);
    assert.equal(JSON.stringify(original), snapshot);
    assert.equal(vm.matrixImportConfirmation, null);
  }
  vm.$destroy();
});

test('继续导入只跳过未匹配文本，直传项保留，空值、数字 0 和原有行合并正确', async() => {
  const { vm, run } = fixture([matrix('a'), matrix('b'), matrix('c')], params => response(params, x => x !== 'bad'));
  const pending = run(await excel([['a', 'b', 'c'], ['bad,bad(1),ok', 0, 'bad']]));
  await waitForDialog(vm, pending);
  assert.equal(vm.matrixImportConfirmation.items.length, 2);
  vm.$el.querySelector('.tsmodal-footer button:last-child').click();
  await pending;
  assert.deepEqual(vm.tbodyList[0].aId.map(x => x.value), ['1', 'id-ok']);
  assert.equal(vm.tbodyList[0].bId[0].text, '0');
  assert.equal(vm.tbodyList[0].cId.length, 0);
  assert.equal(vm.tbodyList[0].keep, true);
  assert.equal(vm.tbodyList[0].uuid, 'old');
  assert.equal(vm.tbodyList[1].uuid, 'tail');
  vm.$destroy();
});

test('联动过滤沿用导入后通知，单独过滤不弹窗，混合异常只确认矩阵缺失', async() => {
  const col = matrix('a', { sourceColumnList: [{ column: 'env', expression: 'equal', valueList: ['dev'] }] });
  const { vm, run, warnings } = fixture([col], params => response(params, x => x !== 'missing'));
  await run(await excel([['a'], ['ok,filtered'], ['ok,filtered']]));
  assert.equal(warnings.length, 1);
  vm.tbodyList[0].aId[0].text = 'edited';
  assert.equal(vm.tbodyList[1].aId[0].text, 'ok');
  const pending = run(await excel([['a'], ['ok,filtered,missing']]));
  await waitForDialog(vm, pending);
  assert.deepEqual(vm.matrixImportConfirmation.items.map(x => x.value), ['missing']);
  assert.equal(warnings.length, 1);
  vm.finishMatrixImportConfirmation(true);
  await pending;
  assert.equal(warnings.length, 2);
  assert.deepEqual(vm.tbodyList[0].aId.map(o => o.text), ['ok']);
  vm.$destroy();
});

test('66 行同一组查询合并为 5 项，逐行保留 132 条缺失明细，销毁弹窗所在表单时取消导入', async() => {
  const keys = ['srcModule', 'srcIp', 'destModule', 'destIp', 'vsIp'];
  const columns = keys.map(key => matrix(key, { matrixUuid: key }));
  const { vm, run, batches } = fixture(columns, params => response(params, text => !text.startsWith('missing')));
  const rows = Array.from({ length: 66 }, () => ['src', 'ok,missing1,missing2', 'dest', 'x,y', 'z']);
  const original = vm.tbodyList;
  const pending = run(await excel([keys, ...rows]));
  await waitForDialog(vm, pending);
  assert.deepEqual(batches.map(batch => batch.length), [5]);
  assert.deepEqual(vm.matrixImportConfirmation.items, rows.flatMap((_, i) =>
    ['missing1', 'missing2'].map(value => ({ rowIndex: i + 2, label: 'srcIp列', value }))
  ));
  vm.$destroy();
  await pending;
  assert.equal(vm.tbodyList, original);
});

test('接口失败或响应残缺时中止导入，不将异常解释为无匹配', async() => {
  const file = await excel([['a'], ['x']]);
  for (const result of [{ Status: 'ERROR' }, { Status: 'OK', Return: { tbodyList: [] } }, { Status: 'OK', Return: { tbodyList: [{}] } }]) {
    const { vm, run } = fixture([matrix('a')], () => result);
    const original = vm.tbodyList;
    await assert.rejects(run(file), /matrix import/i);
    assert.equal(vm.tbodyList, original);
    assert.equal(vm.matrixImportConfirmation, null);
    vm.$destroy();
  }
});
