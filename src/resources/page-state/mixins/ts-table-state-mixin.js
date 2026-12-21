import {sensitive, visibleText} from '../visible-text.js';
import {readableColumn, displayText} from '../display-policy.js';
import BaseStateMixin from './base-state-mixin.js';
import {isVisible, stateText} from '../state-filter.js';

const excluded = new Set(['selection', 'action', 'expander', 'drag']);

export default {
  mixins: [BaseStateMixin],
  // 普通表格仍由采集器透明穿透，不改变编辑表格的字段层级。
  nlPageTable: true,
  methods: {
    // 表格变体可替换表头和主表体来源，列授权、行校验及分页投影保持一致。
    nlPageGetColumnList() {
      return this.showThList;
    },
    // 拖动表体使用实际绑定的列表，防止排序期间按旧顺序取值。
    nlPageGetBody() {
      const body = this.$refs.tbodyRef;
      return {element: body?.$el, list: body?.list};
    },
    // 先按真实展示列确定位置，再取授权交集，避免隐藏列造成错位。
    nlPageGetVisibleColumns(editors = false, policy = this.pageState?.columns) {
      return this.nlPageGetColumnList().map(({key, title, type, pageState}, index) => {
        const rule = Array.isArray(policy) ? policy.includes(key) : policy?.[key];
        const label = stateText(title) || stateText(key);
        // 自带表单语义的控件允许位于未知列，但不能绕过列级排除和显式授权。
        if (key === this.keyName || excluded.has(key) || type === 'html' || pageState?.ignore || pageState?.sensitive || sensitive.test(key + ' ' + label)) return null;
        if (editors && policy === undefined) return {index};
        if (!label || !readableColumn(key, label, type, rule, policy === undefined)) return null;
        return {index, label: label.slice(0, 128), allowed: Array.isArray(rule) ? rule : null};
      }).filter(Boolean);
    },
    // 无可读数据时仅提供非敏感的显示标题，不泄露后台字段名。
    nlPageGetHeaders() {
      return this.nlPageGetColumnList().filter(col => !excluded.has(col.key) && !col.pageState?.ignore &&
        !col.pageState?.sensitive && !sensitive.test(col.key + ' ' + col.title))
        .map(col => stateText(col.title).slice(0, 128)).filter(Boolean).slice(0, 50);
    },
    // 选择标识仅用于本地匹配。保留已失效勾选，避免误当成整页。
    nlPageGetSelection() {
      const ids = this.selectedIndexList.length ? this.selectedIndexList : this.value;
      return new Set(Array.isArray(ids) ? ids : []);
    },
    // 只解析主表体直接数据行，固定表头和展开辅助行不参与映射。
    nlPageGetDisplayRows(ctx, selected) {
      if (!this.tbodyList.length) return [];
      const body = this.nlPageGetBody();
      const rows = Array.from(body.element?.rows || []).filter(row => !row.classList.contains('folder-tr'));
      if (rows.length !== this.tbodyList.length || body.list?.length !== rows.length) {
        ctx.warn('table-row-mismatch');
        return null;
      }
      const result = [];
      const offset = this.canDrag ? 1 : 0;
      rows.forEach((row, index) => {
        const item = body.list[index];
        const key = this.keyName ? item[this.keyName] : index;
        if (selected.size && (key == null || !selected.has(key))) return;
        const cells = Array.from(row.cells).filter(cell => cell.tagName === 'TD').slice(offset);
        if (item !== this.tbodyList[index] || cells.length !== this.nlPageGetColumnList().length || cells.some(cell => cell.colSpan !== 1 || cell.rowSpan !== 1)) {
          ctx.warn('table-cell-mismatch');
          return;
        }
        if (isVisible(row, ctx.visibility)) result.push({item, cells, rowNumber: index + 1});
      });
      // 主键重复时无法确认用户选中了哪一行，不得扩大范围。
      if (selected.size && this.keyName && new Set(result.map(row => row.item[this.keyName])).size !== result.length) {
        ctx.warn('ambiguous-selection');
        return null;
      }
      return result;
    },
    // 截断按字符计数，避免拆开代理对。
    nlPageGetCellText(cell, ctx, allowed, table) {
      const text = displayText(visibleText(cell, ctx, allowed));
      if (text.length <= 500) return text;
      const chars = Array.from(text);
      if (chars.length > 500) table.truncated = true;
      return chars.slice(0, 500).join('');
    },
    // 仅输出选取范围内的父行号，原始主键不进入快照。
    nlPageGetRowRelation(item, numbers) {
      const {parentKey, childCountKey, expandedKey} = this.pageState || {};
      const relation = {};
      if (parentKey && numbers.get(item[parentKey]) && item[parentKey] !== item[this.keyName]) relation.parentRowNumber = numbers.get(item[parentKey]);
      if (childCountKey && Number.isSafeInteger(item[childCountKey]) && item[childCountKey] >= 0) {
        relation.childCount = item[childCountKey];
        if (expandedKey) relation.expanded = !!item[expandedKey];
      }
      return relation;
    },
    // 空列表、加载中与选中记录过期必须区分。
    nlPageGetSelfState(ctx) {
      const config = this.pageState || {};
      if (config.sensitive || ctx.region.status) return null;
      if (config.readable === false) {
        ctx.region.headers = this.nlPageGetHeaders();
        return null;
      }
      if (config.loading || this.loading || !this.tbodyList || this.tbodyList.some(row => config.loadingKey && row[config.loadingKey])) {
        ctx.region.status = 'loading';
        return null;
      }
      // 图表的安全列范围不能被内部表格的列声明放宽，也不使用内部键补全缺失标签。
      const chartColumns = ctx.tableColumns?.get(this);
      let columns = this.nlPageGetVisibleColumns(false, config.columns ?? chartColumns);
      if (ctx.inChart) {
        const heads = this.nlPageGetColumnList();
        columns = columns.filter(({index}) => {
          const head = heads[index];
          return stateText(head.title) && head.pageState?.readable !== false && head.pageState?.includeValue !== false &&
            (!chartColumns || chartColumns.includes(head.key));
        });
      }
      const selected = this.nlPageGetSelection();
      const rows = this.nlPageGetDisplayRows(ctx, selected);
      if (!rows) {
        ctx.region.status = 'unavailable';
        return null;
      }
      // 仅主表体中已核对位置的单元格允许穿透，固定副本和操作区不参与。
      if (!(ctx.inTable instanceof Set)) ctx.inTable = new Set();
      const editors = config.columns === undefined ? this.nlPageGetVisibleColumns(true) : columns.filter(col => !col.allowed);
      for (const {cells} of rows.slice(0, 50)) {
        for (const col of editors) ctx.inTable.add(cells[col.index]);
      }
      if (!columns.length) {
        if (config.columns === undefined) ctx.region.headers = this.nlPageGetHeaders();
        if (selected.size || config.readable === true) ctx.region.status = 'unavailable';
        return null;
      }
      const table = {
        type: 'table', name: this.resizeKey, scope: selected.size ? 'selected' : 'currentPage',
        currentPage: this.currentPage, pageSize: this.pageSize, total: Number(this.rowNum) || 0,
        loadedCount: this.tbodyList.length, selectedCount: selected.size, includedCount: 0,
        columns: columns.map(col => col.label), rows: [],
        truncated: rows.length < (selected.size || this.tbodyList.length)
      };
      const numbers = new Map();
      for (const {item, rowNumber} of rows.slice(0, 50)) {
        const key = item[this.keyName];
        if (key != null) numbers.set(key, numbers.has(key) ? null : rowNumber);
      }
      for (const {item, cells, rowNumber} of rows.slice(0, 50)) {
        const values = columns.map(col => this.nlPageGetCellText(cells[col.index], ctx, col.allowed, table));
        table.rows.push({rowNumber, ...this.nlPageGetRowRelation(item, numbers), values});
      }
      table.includedCount = table.rows.length;
      if (rows.length > 50) table.truncated = true;
      return table;
    },
    // 表格正文单独投影，控件由采集器按原层级穿透。
    nlPageGetChildrenState() {
      return [];
    }
  }
};
