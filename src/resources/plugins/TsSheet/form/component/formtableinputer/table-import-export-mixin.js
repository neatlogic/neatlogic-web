import ExcelJS from 'exceljs';
import FileSaver from 'file-saver';
import filterReaction from '../../reaction/filter.js';
import filterValueMixin from '../common/filter-value-mixin.js';
import { hasFilterValue } from '../../reaction/filter-source.js';
export default {
  // 处理表格导入导出的mixin
  data() {
    return {
      maxSize: 1024 * 10,
      isShowExportExcel: true,
      isShowExportExcelTemplate: true,
      isImportOperationLoading: false,
      matrixImportConfirmation: null,
      matrixSearchParamBatchSize: MATRIX_COLUMN_DATA_SEARCH_FORBATCH_INPUT_PARAM_SEARCH_PARAM_LIST_SIZE,
      matrixSearchRequestConcurrency: MATRIX_COLUMN_DATA_SEARCH_FORBATCH_REQUEST_CONCURRENCY,
      dataValidateFormList: ['formselect', 'formradio', 'formcheckbox'] // 用于导出表格下拉列表数据有效性设置的组件列表：下拉框、单选框、多选框
    };
  },
  beforeDestroy() {
    this.finishMatrixImportConfirmation(false);
  },
  methods: {
    finishMatrixImportConfirmation(confirmed) {
      if (!this.matrixImportConfirmation) return;
      this.matrixImportConfirmation.resolve(confirmed);
      this.matrixImportConfirmation = null;
    },
    handleFormatError(file) {
      this.$Notice.warning({
        title: this.$t('message.incorrectformat'),
        desc: this.$t('form.validate.fileformat', { target: file.name })
      });
    },
    handleMaxSize(file) {
      this.$Notice.warning({
        title: this.$t('page.uploadfilelimit', { target: this.maxSize / 1024 }),
        desc: `${file.name}`
      });
    },
    async exportExcelTemplate({ extraList = [], formItem } = {}) {
      extraList = extraList.filter(column => column.handler !== 'formtableselector');
      // 导出模板
      this.isShowExportExcelTemplate = false;
      const _workbook = new ExcelJS.Workbook();
      const _sheet1 = _workbook.addWorksheet('sheet1'); // 添加工作表
      const { columnsList = [], columnsUuidList = [] } = this._generateExcelHeaderConfig({ extraList: extraList }) || {}; // 设置表头
      _sheet1.columns = columnsList;
      await this._setExportTableThead({ _workbook, _sheet1, columnsUuidList, extraList: extraList });
      _workbook.xlsx.writeBuffer().then(buffer => {
        // 导出表格
        let _file = new Blob([buffer], {
          type: 'application/octet-stream'
        });
        new Promise((resolve, reject) => {
          try {
            const tableName = formItem?.label ? `${formItem.label}_模板` : this.$t('term.framework.excelinputtemplate');
            FileSaver.saveAs(_file, `${tableName}_${this.$utils.getCurrenttime('yyyyMMddHHmmss')}.xlsx`);
            resolve(this.$t('page.success'));
          } catch (error) {
            reject(this.$t('page.fail'));
          }
        }).finally(message => {
          this.isShowExportExcelTemplate = true;
        });
      });
    },
    async exportExcelData({ tbodyList = [], extraList = [], selectedCurrentPageMap = {}, formItem = {} } = {}) {
      extraList = extraList.filter(column => column.handler !== 'formtableselector');
      // 导出表格数据
      this.isShowExportExcel = false;
      const _workbook = new ExcelJS.Workbook(); // 创建工作簿
      let _sheet1 = _workbook.addWorksheet('sheet1'); // 添加工作表
      const { columnsList = [], columnsUuidList = [] } = this._generateExcelHeaderConfig({ extraList: extraList }) || {}; // 设置表头
      _sheet1.columns = columnsList;
      let deepClonetbodyList = this.$utils.deepClone(tbodyList);
      if (!this.$utils.isEmpty(selectedCurrentPageMap)) {
        // 选中行导出
        deepClonetbodyList = deepClonetbodyList.filter((row) => selectedCurrentPageMap[row.uuid]);
      }
      deepClonetbodyList.forEach(item => {
        // 添加数据
        if (item) {
          for (let key in item) {
            if (key != 'uuid' && key != '_selected') {
              const selectedItem = extraList.find(extraItem => extraItem.uuid == key);
              const { handler = '' } = selectedItem || {};
              if (handler == 'formtable') {
                this.$set(item, [key], null);
              } else if (handler == 'formradio' || handler == 'formcheckbox' || handler == 'formselect') {
                this.$set(item, [key], this._convertToCommaSeparatedText(item[key]));
              } else if (handler == 'formupload') {
                if (item[key] && item[key].length > 0) {
                  this.$set(item, [key], item[key].map(v => v.name).join(';'));
                } else {
                  this.$set(item, [key], '');
                }
              }
            }
          }
          _sheet1.addRow({ ...item });
        }
      });
      await this._setExportTableThead({ _workbook, _sheet1, columnsUuidList, extraList });
      _workbook.xlsx.writeBuffer().then(buffer => {
        let _file = new Blob([buffer], {
          type: 'application/octet-stream'
        });
        new Promise((resolve, reject) => {
          try {
            const tableName = formItem?.label ? `${formItem.label}_数据` : '表格输入数据';
            FileSaver.saveAs(_file, `${tableName}_${this.$utils.getCurrenttime('yyyyMMddHHmmss')}.xlsx`);
            resolve(this.$t('page.success'));
          } catch (error) {
            reject(this.$t('page.fail'));
          }
        }).finally(() => {
          this.isShowExportExcel = true;
        });
      });
    },
    handleBeforeUpload({ file, extraList = [], tbodyList = [] }) {
      if (this.isImportOperationLoading) return false;
      this.isImportOperationLoading = true;
      this._handleExcelImportData({ file, extraList, tbodyList }).catch(() => {
        this.$Notice.error({ title: this.$t('message.importfailed') });
      }).finally(() => {
        this.isImportOperationLoading = false;
      });
      return false; // 阻止自动上传，完全前端处理。
    },
    async _handleExcelImportData({ file, extraList = [], tbodyList = [] }) {
      // 导入表格
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(file);

      const sheet = workbook.getWorksheet(1);
      if (!sheet) return;

      const theadList = this._filterTheadColumns().filter(th => !this.config.dataConfig.some(column => column.uuid === th.key && column.handler === 'formtableselector'));
      const allRows = [];
      const matrixCells = [];
      const columns = new Map(extraList.map(column => [column.uuid, column]));

      const firstRow = sheet.getRow(1);
      const excelTitles = firstRow.values.slice(1); // 去掉空的第 0 项，序号那一列

      // 1. 构建 enName => key 映射，例如： {"moduleName": "715fd0d0742a4b7badeaf147e2a9a1f6"}
      const keyMap = {};
      theadList.forEach(item => {
        if (item?.enName) {
          keyMap[item.enName] = item.key;
        }
      });

      // 2. 构建列索引 => 字段 key 映射（列号从 1 开始）
      const colIndexToKeyMap = {};
      excelTitles.forEach((title, index) => {
        // 使用正则表达式提取第一个 [] 中的内容
        const match = String(title).match(/^\[([^\]]+)\]/);
        const extractedTitle = match ? match[1] : title?.toString().trim();
        const key = keyMap[extractedTitle]; // 根据表单表格配置的key(英文名称)和导入表格的表头，进行匹配拿到对应列的序号
        if (key) {
          colIndexToKeyMap[index + 1] = key;
        }
      });
      const rowCount = this._getRowCount(sheet);
      for (let rowIndex = 2; rowIndex <= rowCount; rowIndex++) {
        const rowValue = {};
        sheet.getRow(rowIndex).eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const key = colIndexToKeyMap[colNumber];
          const column = columns.get(key);
          if (!column) return;

          if (column.config?.dataSource === 'matrix') {
            matrixCells.push({ rowIndex, rowValue, column, text: cell.text });
          } else {
            rowValue[key] = this._setDisplayValueByCompType({ uuid: key, value: cell.value, extraList });
          }
        });
        allRows.push(rowValue);
      }

      const unmatched = await this._searchMatrixColumnData(matrixCells);
      if (this._isDestroyed) return;
      if (unmatched.length) {
        // 等用户确认后才合并旧数据，取消时不触发赋值或联动。
        const confirmed = await new Promise(resolve => {
          this.matrixImportConfirmation = { items: Object.freeze(unmatched), resolve };
        });
        if (!confirmed || this._isDestroyed) return;
      }
      const newTbodyList = this.$utils.deepClone(tbodyList) || [];
      allRows.forEach((rowValue, index) => {
        const oldRow = newTbodyList[index];
        newTbodyList[index] = this.$utils.isEmpty(oldRow)
          ? { ...rowValue, uuid: this.$utils.setUuid() }
          : { ...oldRow, ...rowValue };
      });
      const invalidCells = await this._filterImportedMatrixRows(newTbodyList.slice(0, allRows.length), extraList);
      this.tbodyList = newTbodyList;
      if (invalidCells.length) {
        invalidCells.sort((a, b) => a.rowIndex - b.rowIndex);
        this.$Notice.warning({
          title: this.$t('term.framework.tableimportfiltertitle'),
          duration: 30,
          // 列名和导入值通过文本节点展示，避免被通知组件当作 HTML 解析。
          render: h => h('div', { class: 'mt-xs lh-2 pre' }, [
            h('p', { class: 'mb-md' }, this.$t('term.framework.tableimportfiltersummary', { count: invalidCells.length })),
            h('div', { class: 'pb-xs', style: { maxHeight: '200px', overflowY: 'auto' } },
              invalidCells.map(({ rowIndex, label, value }) => h('p', { class: 'mb-md' }, this.$t('term.framework.tableimportfilterdetail', {
                row: rowIndex, column: label, value
              }))))
          ])
        });
      }
    },
    async _filterImportedMatrixRows(rows, extraList) {
      // 导入值不能仅凭矩阵中存在就直接回显；未挂载的分页行也必须应用相同过滤规则。
      const definitions = [...(this.config.dataConfig || extraList), ...(this.effectiveReferenceFormItemList || this.formItemList || [])];
      const columns = extraList.filter(column => this.dataValidateFormList.includes(column.handler) && column.config?.dataSource === 'matrix');
      const pending = new Map(columns.map(column => [column.uuid, column]));
      const invalidCells = [];
      const requestCache = new Map();
      const recordInvalid = (column, rowIndex, value) => {
        const values = Array.isArray(value) ? value : [value];
        invalidCells.push({
          rowIndex: rowIndex + 2, label: column.label || column.uuid,
          value: values.map(item => item && typeof item === 'object' ? item.text ?? item.value : item).join(', ')
        });
      };
      const clearCell = (row, column, rowIndex) => {
        if (!this.$utils.isEmpty(row[column.uuid])) recordInvalid(column, rowIndex, row[column.uuid]);
        row[column.uuid] = column.config.isMultiple || column.handler === 'formcheckbox' ? [] : null;
      };
      while (pending.size) {
        // 先校验过滤条件引用的列，避免下游继续使用已被剔除的上游值。
        const ready = [...pending.values()].filter(column => {
          const refs = [
            ...(column.config.sourceColumnList || []).map(item => item.valueColumn),
            ...(column.reaction?.filter?.ruleList || []).map(rule => (rule.formItemUuid || '').split('#')[0])
          ];
          return !refs.some(uuid => pending.has(uuid));
        });
        if (!ready.length) {
          // 循环依赖无法得到稳定的有效选项，不允许直接保留导入值。
          pending.forEach(column => rows.forEach((row, index) => clearCell(row, column, index)));
          break;
        }
        const tasks = [];
        ready.forEach(column => rows.forEach((row, index) => {
          if (this.$utils.isEmpty(row[column.uuid])) return;
          tasks.push(async() => {
            const view = {
              formItem: column, formData: { ...(this.formData || {}), ...row },
              formItemList: definitions, extraFormItemList: [], filter: [], $utils: this.$utils,
              $set: (object, key, value) => { object[key] = value; },
              addExecuteCount() {}, ...filterValueMixin.methods
            };
            filterReaction({ reaction: column.reaction?.filter || {}, view });
            const filterList = this.$utils.deepClone(view.filter);
            let canQuery = view.filterReady;
            (column.config.sourceColumnList || []).forEach(source => {
              if (!source.column) return;
              let values = source.valueList || [];
              if (source.valueColumn) {
                const value = row[source.valueColumn];
                values = (Array.isArray(value) ? value : [value]).map(item => item && typeof item === 'object' ? item.value : item).filter(hasFilterValue);
                if (!values.length) canQuery = false;
              }
              if (source.valueColumn || source.expression) {
                filterList.push({ uuid: source.column, expression: source.valueColumn ? 'equal' : source.expression, valueList: values });
              }
            });
            if (!canQuery) {
              clearCell(row, column, index);
              return;
            }
            const { matrixUuid, mapping = {}, hiddenFieldList = [] } = column.config;
            if (!filterList.length && !hiddenFieldList.length) return;
            const params = { matrixUuid, valueField: mapping.value, textField: mapping.text, filterList, needPage: false };
            if (hiddenFieldList.length) params.hiddenFieldList = hiddenFieldList.map(item => item.value);
            const key = JSON.stringify(params);
            if (!requestCache.has(key)) {
              requestCache.set(key, this.$api.framework.matrix.getMatrixDataForSelect(params).then(res => {
                // 请求失败时终止本次导入，防止把校验失败误当成没有候选项。
                if (res?.Status !== 'OK' || !Array.isArray(res.Return?.dataList)) throw new Error('Matrix import validation failed');
                return res.Return.dataList;
              }));
            }
            const allowed = await requestCache.get(key);
            const value = row[column.uuid];
            const candidates = Array.isArray(value) ? value : [value];
            const resolved = candidates.map(item => allowed.find(option => this.$utils.isSame(option.value, item && typeof item === 'object' ? item.value : item)));
            // 过滤结果也来自共享的候选列表，回填时同样隔离各行的选项对象。
            const matched = resolved.filter(Boolean).map(option => ({ ...option }));
            if (matched.length !== candidates.length) recordInvalid(column, index, candidates.filter((item, candidateIndex) => !resolved[candidateIndex]));
            row[column.uuid] = column.config.isMultiple || column.handler === 'formcheckbox' ? matched : matched[0] || null;
          });
        }));
        let taskIndex = 0;
        const worker = async() => {
          while (taskIndex < tasks.length) await tasks[taskIndex++]();
        };
        await Promise.all(Array.from({ length: Math.min(this.matrixSearchRequestConcurrency || 1, tasks.length) }, () => worker()));
        ready.forEach(column => pending.delete(column.uuid));
      }
      return invalidCells;
    },
    async _fetchMatrixDataConcurrently({ columnsUuidList = [], extraList = [] }) {
      // 并发获取矩阵数据
      let searchParamConfig = {};
      let uuidList = [];
      let resultConfig = {};
      let ajaxRequest = [];
      extraList
        .filter(v => v && columnsUuidList.includes(v.uuid) && this.dataValidateFormList.includes(v.handler))
        .forEach(item => {
          const { dataSource, matrixUuid = '', mapping = {} } = item.config || {};
          if (dataSource === 'matrix') {
            uuidList.push(item.uuid);
            searchParamConfig[item.uuid] = {
              matrixUuid: matrixUuid,
              valueField: mapping.value,
              textField: mapping.text,
              needPage: false
            };
          }
        });
      for (let key in searchParamConfig) {
        ajaxRequest.push(this.$api.framework.matrix.getMatrixDataForSelect(searchParamConfig[key]));
      }
      try {
        const resultList = await Promise.all(ajaxRequest);
        if (resultList && resultList.length > 0) {
          resultList.forEach((res, index) => {
            let { Status = '', Return = {} } = res || {};
            let { dataList = [] } = Return || {};
            if (Status && Status == 'OK') {
              resultConfig[uuidList[index]] = this._generateExcelDropdownValuesList(dataList);
            }
          });
        }
      } catch (error) {
        console.error('error', error);
      }
      return resultConfig;
    },
    async _setExportTableThead({ _workbook, _sheet1, columnsUuidList = [], extraList = [] }) {
      // 设置导出表格的表头，以及设置(下拉、单选、多选、复选)数据有效性
      this._setTableHeaderFirstRowStyle(_sheet1); // 设置表头样式
      const startRow = 2;
      const endRow = 1000;
      const _worksheetDataSource = _workbook.addWorksheet('数据源勿删'); // 从第二个工作表开始
      const resultConfig = await this._fetchMatrixDataConcurrently({ columnsUuidList: columnsUuidList, extraList: extraList || [] });
      extraList.forEach((item, index) => {
        if (item && columnsUuidList.includes(item.uuid) && this.dataValidateFormList.includes(item.handler)) {
          const { dataSource = '', dataList = [] } = item.config || {};
          const formulaeList = dataSource === 'matrix' ? resultConfig[item.uuid] || [] : this._generateExcelDropdownValuesList(dataList);
          let columnsIndex = index + 1;
          _worksheetDataSource.getColumn(columnsIndex).values = formulaeList; // 设置数据有效性
          const columnsName = this.$utils.translateNumber(columnsIndex, 'en');
          for (let row = startRow; row <= endRow; row++) {
            const worksheetRow = _sheet1.getRow(row);
            const cell = worksheetRow.getCell(`${columnsName}`);
            cell.dataValidation = {
              type: 'list',
              allowBlank: false,
              formulae: [`数据源勿删!$${columnsName}$1:$${columnsName}$${formulaeList.length}`]
            };
          }
        }
      });
    },
    async _searchMatrixColumnData(cells) {
      // 缓存仅限本次导入。单元格按 Excel 行列顺序保留，查询去重不影响原始值和报错位置。
      const queries = new Map();
      for (const cell of cells) {
        const { matrixUuid, mapping = {} } = cell.column.config;
        cell.direct = [];
        cell.texts = [];
        for (const token of cell.text.split(',')) {
          if (!token) continue;
          const option = this._parseParenthesesContent(token);
          // forbatch 原本直接回显“名称(值)”并排在纯文本结果之前，不能用它抵消同名文本的缺失。
          if (option) cell.direct.push(option);
          else cell.texts.push(token);
        }
        if (!cell.texts.length) continue;
        if (!matrixUuid || !mapping.text || !mapping.value) throw new Error('Missing matrix import mapping');
        const params = {
          matrixUuid,
          textField: mapping.text,
          valueField: mapping.value,
          defaultValue: [...new Set(cell.texts)]
        };
        const key = JSON.stringify(params);
        if (!queries.has(key)) queries.set(key, { params });
        cell.query = queries.get(key);
      }
      const queryList = [...queries.values()];
      const requestList = this._generateMatrixSearchRequestList({
        list: queryList.map(query => query.params),
        batchSize: this.matrixSearchParamBatchSize
      });
      await this._searchMatrixColumnDataByBatch({ requestList, requestConcurrency: this.matrixSearchRequestConcurrency, queryList });

      const unmatched = [];
      for (const { rowIndex, rowValue, column, direct, texts, query } of cells) {
        const options = direct;
        for (const text of texts) {
          const option = query.options.get(text);
          if (option) {
            // 避免后续编辑和逐行联动修改其他单元格的同一选项。
            options.push({ ...option });
          } else {
            unmatched.push({ rowIndex, label: column.label || column.key, value: text });
          }
        }
        rowValue[column.uuid] = column.config.isMultiple || column.handler === 'formcheckbox' ? options : options[0] || null;
      }
      return unmatched;
    },
    _generateMatrixSearchRequestList({ list = [], batchSize = 50 } = {}) {
      let requestList = [];
      for (let index = 0; index < list.length; index += batchSize) {
        requestList.push({
          startIndex: index,
          searchParamList: list.slice(index, index + batchSize)
        });
      }
      return requestList;
    },
    async _searchMatrixColumnDataByBatch({ requestList, requestConcurrency = 1, queryList }) {
      let currentIndex = 0;
      const request = async() => {
        while (currentIndex < requestList.length) {
          const { startIndex, searchParamList } = requestList[currentIndex++];
          const res = await this.$api.framework.form.searchMatrixColumnData({ searchParamList });
          const results = res?.Return?.tbodyList;
          if (res?.Status !== 'OK' || !Array.isArray(results) || results.length !== searchParamList.length) {
            throw new Error('Matrix import lookup failed');
          }
          results.forEach((result, index) => {
            if (!Array.isArray(result?.dataList)) throw new Error('Missing matrix import results');
            const options = new Map();
            for (const option of result.dataList) {
              if (option?.text == null || option.value == null) throw new Error('Invalid matrix import option');
              options.set(option.text, option);
            }
            queryList[startIndex + index].options = options;
          });
        }
      };
      const workerCount = Math.min(requestConcurrency, requestList.length);
      await Promise.all(Array.from({ length: workerCount }, () => request()));
    },
    _getRowCount(sheet) {
      // 获取非空行的数量
      let rowCount = 0;
      // 遍历所有行
      for (let i = 1; i <= sheet.rowCount; i++) {
        const row = sheet.getRow(i);
        let isEmpty = true;
        // 检查行是否有非空单元格
        if (row) {
          for (const key in row) {
            if (!this.$utils.isEmpty(row[key])) {
              isEmpty = false;
              break;
            }
          }
        }
        if (!isEmpty) {
          rowCount++;
        }
      }
      return rowCount;
    },
    _generateExcelHeaderConfig({ extraList = [] } = {}) {
      // 生成 Excel 导出所需的表头配置
      let columnsList = [];
      let columnsUuidList = [];
      const tableTheadList = this._filterTheadColumns().filter(th => !(this.config?.dataConfig || []).some(column => column.uuid === th.key && column.handler === 'formtableselector'));
      tableTheadList.forEach(item => {
        if (item?.key && item?.title) {
          if (!this._findExcludedTableComponentByUuid({ uuid: item.key, extraList: extraList })) {
            let headerText = `[${item.enName}]`;
            if (headerText && item.title) {
              headerText += `${item.title}`;
            }
            columnsList.push({
              header: headerText,
              key: item.key,
              width: 35,
              style: this._getDateTimeCellFormat({ uuid: item.key, extraList: [] }) // 单元格格式为文本类型，解决日期和时间导入时类型是Date日期的类型
            });
            columnsUuidList.push(item.key);
          }
        }
      });
      return {
        columnsList: columnsList,
        columnsUuidList: columnsUuidList
      };
    },
    _setTableHeaderFirstRowStyle(_sheet1) {
      // 设置表格表头第一行的样式
      const headerRow = _sheet1.getRow(1); // 获取第一行
      headerRow.eachCell((cell, colNum) => {
        cell.font = {
          bold: true,
          size: 12,
          color: { argb: 'FFFFFFFF' }
        };
        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle',
          wrapText: false
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF3368FF' }
        };
      });
    },
    _generateExcelDropdownValuesList(dataList) {
      // 处理数据列表，生成适用于 Excel 表格下拉列表的组合值列表
      let resultList = [];
      for (const item of dataList) {
        if (!this.$utils.isEmpty(item.value)) {
          let combineValue = '';
          if (this.$utils.isSame(item.text, item.value)) {
            combineValue = item.value;
          } else {
            combineValue = item.text ? `${item.text}(${item.value})` : item.value;
          }
          if (!this.$utils.isEmpty(combineValue)) {
            resultList.push(combineValue);
          }
        }
      }
      return resultList;
    },
    _getDateTimeCellFormat({ uuid = '', extraList = [] } = {}) {
      // 设置日期或时间类型单元格的格式
      const componentsList = ['formdate', 'formtime'];
      const foundItem = extraList.find(item => {
        return item.uuid && item.uuid === uuid && componentsList.includes(item.handler);
      });
      const formatObj = foundItem ? { numFmt: '@' } : {};
      return formatObj;
    },
    _findExcludedTableComponentByUuid({ uuid = '', extraList = [] } = {}) {
      // 排除表格输入组件
      const componentsList = ['formtable'];
      const foundItem = extraList.find(item => {
        return item.uuid && item.uuid === uuid && componentsList.includes(item.handler);
      });
      return foundItem;
    },
    _convertToCommaSeparatedText(value) {
      // 将值转换为以逗号分隔文本字符串
      let valueList = [];
      if (typeof value == 'string') {
        return value;
      } else if (typeof value == 'object' && value?.['text']) {
        return value['text'];
      } else if (Array.isArray(value)) {
        valueList = value.map(item => item['text']).filter(Boolean);
      }
      return valueList.join(',');
    },
    _parseParenthesesContent(str) {
      // 解析括号前后的值
      if (typeof str === 'string') {
        const regex = /(.*?)\((.*?)\)/; // 获取：I级(e1605edbcd974284982cd69944adf2df) 括号前面的值和括号里面的值
        const match = str.match(regex);
        return match && match.length > 2 ? { text: match[1], value: match[2] } : '';
      }
      return '';
    },
    _setDisplayValueByCompType({uuid, value, extraList = []} = {}) {
      // 根据组件类型设置回显值
      if (this.$utils.isEmpty(value)) {
        return '';
      }
      const selectedItem = extraList.find(extraItem => extraItem.uuid == uuid);
      const { config: { dataSource = '', isMultiple = false } = {}, handler = '' } = selectedItem || {};
      const handleSingleValue = val => {
        const { text: tempText, value: tempValue } = this._parseParenthesesContent(val);
        return {
          text: tempText || val,
          value: tempValue || val
        };
      };
      if (dataSource == 'static') {
        if (isMultiple || handler == 'formcheckbox') {
          if (typeof value == 'string') {
            return value.split(',').map(handleSingleValue);
          } else if (typeof value == 'number') {
            resultValue = [{ text: String(value), value: value }];
          } else {
            return [handleSingleValue(value)];
          }
        } else {
          return handleSingleValue(value);
        }
      }
      return typeof value == 'number' ? String(value) : value;
    },
    _filterTheadColumns() {
      // 过滤表头列属性
      const filterKeyList = ['selection', 'number', 'delete', 'drag'];
      return this.theadList.filter(v => v && !filterKeyList.includes(v.key));
    }
  }
};
