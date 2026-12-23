// 表格输入下拉框必填校验回归测试，运行 node --test scripts/check-table-input-select.cjs。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { transformSync } = require('@babel/core');
const { parseComponent } = require('vue/compiler-sfc');

// 加载组件及实际校验工具，隔离页面初始化、样式和其他无关依赖。
const dependencies = { lodash: require('lodash'), '@/resources/init.js': { $t: key => key } };
function load(file) {
  const filename = path.resolve(__dirname, '../src/resources', file);
  const source = fs.readFileSync(filename, 'utf8');
  const script = file.endsWith('.vue') ? parseComponent(source).script.content : source;
  const { code } = transformSync(script, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] });
  const result = {};
  vm.compileFunction(code, ['exports', 'require'], { filename })(result, name => dependencies[name] || {});
  return result.default;
}
const $utils = load('assets/js/util.js');
dependencies['./column-item-mixin.js'] = { methods: {} };
dependencies['@/resources/plugins/TsForm/TsValidtor'] = { default: load('plugins/TsForm/TsValidtor.js') };
const table = load('plugins/TsSheet/form/component/formtableinputer/index.vue');
const select = load('plugins/TsForm/TsFormSelect.vue');

// 用下拉框 change 事件的第三个参数更新单元格，与 formselect.vue 一致。
function createTable(multiple, isRequired = true) {
  const row = { uuid: 'row', choice: null };
  const column = { uuid: 'choice', handler: 'formselect', label: '选项', isPC: true, config: { isRequired, isMultiple: multiple } };
  const grid = {
    ...table.methods, $utils, $t: key => key, formItem: { key: 'table' }, config: { dataConfig: [column] },
    nestedSelectorColumns: [], nestedSelectorStates: {}, tablePageConfig: { pageSize: 5 }, tbodyList: [row],
    $emit() {}, $set: require('vue').set
  };
  table.watch['config.dataConfig'].handler.call(grid);
  const input = {
    ...select.methods, $utils, multiple, isCustomValue: true, valueName: 'value', textName: 'text',
    selectedList: [], currentValue: null, currentValidList: [], $refs: {},
    hideOption() {}, scrollTop() {}, updatePosition() {},
    $emit(event, value, object, item) {
      if (event === 'change') grid.changeRow({ row, extraUuid: column.uuid, value: item });
    }
  };
  return { grid, input, errors: () => grid.validTbodyList().map(item => item.attrUuid) };
}

// 单选和多选清空后即使整行没有其他数据，也要阻止提交。重新选择后可通过。
for (const multiple of [false, true]) {
  test((multiple ? '多选' : '单选') + '清空后仍需填写', () => {
    const { input, errors } = createTable(multiple);
    input.toggleSelect({ value: 'a' });
    if (multiple) input.toggleSelect({ value: 'b' });
    assert.deepEqual(errors(), []);
    input.clearValue();
    assert.deepEqual(errors(), ['choice']);
    input.toggleSelect({ value: 'a' });
    assert.deepEqual(errors(), []);
  });
}

// 多选仅在移除最后一项时报错，删除整行后不再校验该行。
test('逐项移除多选值后删除空行', () => {
  const { grid, input, errors } = createTable(true);
  input.toggleSelect({ value: 'a' });
  input.toggleSelect({ value: 'b' });
  input.deleteSeleted(0, 'a');
  assert.deepEqual(errors(), []);
  input.deleteSeleted(0, 'b');
  assert.deepEqual(errors(), ['choice']);
  grid.pagedTbodyList = grid.tbodyList;
  grid.deleteItem(grid.tbodyList[0]);
  assert.deepEqual(errors(), []);
});

// 非必填下拉框继续允许清空。
test('非必填下拉框清空后通过校验', () => {
  const { input, errors } = createTable(false, false);
  input.toggleSelect({ value: 'a' });
  input.clearValue();
  assert.deepEqual(errors(), []);
});
