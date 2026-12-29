<template>
  <div v-if="isReady">
    <div v-if="!disabled && !readonly" class="mb-sm action-group">
      <div v-if="canAdd" class="action-item">
        <Button @click="addData()">{{ $t('dialog.title.addtarget', { target: $t('page.data') }) }}</Button>
      </div>
      <div v-if="isShowDeleteBtn && !$utils.isEmpty(pagedTbodyList)" class="action-item">
        <Button @click.stop="removeSelectedItem">{{ $t('dialog.title.deletetarget', { target: $t('page.data') }) }}</Button>
      </div>
      <template v-if="canShowImportExportBtn">
        <span
          v-if="isShowExportExcelTemplate"
          class="action-item tsfont-download"
          @click="() => exportExcelTemplate({
            extraList: extraList,
            formItem: formItem
          })"
        >
          {{ $t('page.exporttemplate') }}
        </span>
        <span v-else class="action-item">
          <Icon
            type="ios-loading"
            size="18"
            class="loading"
          ></Icon>
          {{ $t('page.exporttemplate') }}
        </span>
        <span
          v-if="isShowExportExcel"
          class="action-item tsfont-download"
          @click.stop="exportExcelData({
            extraList: extraList,
            formItem: formItem,
            tbodyList: tbodyList,
            selectedCurrentPageMap: selectedCurrentPageMap,
          })"
        >
          {{ $t('term.framework.exporttable') }}
        </span>
        <span v-else class="action-item">
          <Icon
            type="ios-loading"
            size="18"
            class="loading"
          ></Icon>
          {{ $t('term.framework.exporttable') }}
        </span>
      </template>
      <template v-if="canShowImportExportBtn">
        <Upload
          ref="upload"
          :show-upload-list="false"
          :default-file-list="[]"
          :format="['xlsx']"
          :max-size="maxSize"
          :on-format-error="handleFormatError"
          :on-exceeded-size="handleMaxSize"
          :before-upload="(file)=> handleBeforeUpload({
            file: file,
            extraList: extraList,
            tbodyList: tbodyList
          })"
          type="drag"
          action=""
          class="forminputtable-upload ml-sm"
          style="display: inline-block"
        >
          <span class="tsfont-upload">{{ $t('term.framework.importtable') }}</span>
        </Upload>
      </template>
    </div>
    <Loading :loadingShow="isImportOperationLoading && !matrixImportConfirmation" type="fix"></Loading>
    <TableImportUnmatchedDialog
      v-if="matrixImportConfirmation"
      :items="matrixImportConfirmation.items"
      @confirm="finishMatrixImportConfirmation(true)"
      @cancel="finishMatrixImportConfirmation(false)"
    />
    <div v-if="canShowImportExportBtn && nestedSelectorColumns.length && !readonly && !disabled" class="text-grey mb-sm">
      {{ $t('form.nestedSelector.excelUnsupported') }}
    </div>
    <template v-if="showTable">
      <template v-if="hasColumn">
        <div class="tstable-container border bg-grey radius-lg tstable-no-fixedHeader">
          <div>
            <table class="tstable-body">
              <thead>
                <tr>
                  <th v-for="(col) in theadList" :key="col.key">
                    <div v-if="col.key === 'selection'">
                      <Checkbox
                        v-model="isSelectAllCurrentPage"
                        :disabled="readonly || disabled"
                        @on-change="selectAllCurrentPage"
                      ></Checkbox>
                    </div>
                    <span v-else :class="col.isRequired ? 'require-label' : ''" :style="col.width ? {width: col.width} : {}">{{ col.title }}</span>
                  </th>
                </tr>
              </thead>
              <VueDraggable
                v-model="pagedTbodyList"
                :disabled="readonly || disabled"
                :animation="150"
                tag="tbody"
                handle=".tsfont-drag"
                class="tbody-main"
                draggable="tr"
              >
                <tr
                  v-for="(row, index) in pagedTbodyList"
                  :key="row.uuid"
                >
                  <td v-if="config.isCanDrag && hasDragColumn">
                    <span class="tsfont-drag" style="cursor:move;"></span>
                  </td>
                  <td v-if="hasDelete">
                    <div class="flex-start">
                      <span class="tsfont-plus text-action mr-nm" @click.stop="addRow(index)"></span>
                      <span class="tsfont-close text-action mr-nm" @click.stop="deleteItem(row)"></span>
                    </div>
                  </td>
                  <td v-if="hasDelete">
                    <Checkbox
                      :value="selectedCurrentPageMap[row.uuid]"
                      :disabled="readonly || disabled"
                      @on-change="handleSelectedRow($event, row)"
                    ></Checkbox>
                  </td>
                  <td v-if="config.isShowNumber">
                    {{ index + 1 }}
                  </td>
                  <td v-for="extra in extraList" :key="`${row.uuid}_ ${extra.uuid}`" @click.stop>
                    <ColumnItem
                      :ref="`formitem_${row.uuid}${extra.uuid}`"
                      :rowData="row"
                      :rowUuid="row.uuid"
                      :extraUuid="extra.uuid"
                      :nestedSelectorState="nestedSelectorStates[`${row.uuid}_${extra.uuid}`]"
                      :reactionData="getReactionData(extra, row)"
                      :reactionValueData="getReactionValueData(extra, row)"
                      :isReactionPending="!!pendingReactionValuesMap[`${row.uuid}_${extra.uuid}`]"
                      :expressionData="getExpressionData(extra)"
                      class="form-item-width"
                      @retryNestedSelector="retryNestedSelector"
                      @editNestedSelector="editNestedSelector"
                      @changeNestedExtra="changeNestedExtra"
                      @change="changeRow"
                      @getCurrentRowData="getCurrentRowData"
                      @reactionReady="$delete(pendingReactionValuesMap, `${row.uuid}_${extra.uuid}`)"
                    ></ColumnItem>
                  </td>
                </tr>
              </VueDraggable>
            </table>
          </div>
        </div>
        <div v-if="tablePageConfig.rowNum > tablePageConfig.defaultShowSize && tablePageConfig.pageSize > 0" ref="tablepage" class="tstable-page text-right">
          <Page
            size="small"
            :showSizer="true"
            :showTotal="true"
            :total="tablePageConfig.rowNum"
            :current="tablePageConfig.currentPage"
            :page-size="tablePageConfig.pageSize"
            :page-size-opts="tablePageConfig.pageSizeOpts"
            :transfer="true"
            @on-change="changeCurrent"
            @on-page-size-change="changePageSize"
          />
        </div>
      </template>
      <TsSimpleTable v-else :theadList="theadList"></TsSimpleTable>
    </template>
  </div>
</template>
<script>
import base from '../base.vue';
import validmixin from '../common/validate-mixin.js';
import conditionMixin from './condition-mixin.js';
import expressionMixin from './expression-mixin.js';
import TableImportExportMixin from './table-import-export-mixin.js';
import TableImportUnmatchedDialog from './table-import-unmatched-dialog.vue';
import NestedSelectorMixin from './nested-selector-mixin.js';
import ColumnItemMixin from './column-item-mixin.js';
import { FORMITEMS } from '@/resources/plugins/TsSheet/form/formitem-list.js';
export default {
  name: '',
  components: {
    TableImportUnmatchedDialog,
    VueDraggable: () => import('vuedraggable'),
    TsSimpleTable: () => import('@/resources/components/TsSimpleTable/index.vue'),
    ColumnItem: () => import('@/resources/plugins/TsSheet/form/component/formtableinputer/column-item.vue')
  },
  extends: base,
  mixins: [validmixin, conditionMixin, expressionMixin, TableImportExportMixin, NestedSelectorMixin],
  props: {
    readonly: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false }
  },
  provide() {
    return {
      getFormDataForWatch: () => this.formDataForWatch,
      extraFormItemList: this.frozenExtraFormItemList,
      extendConfigList: this.frozenExtendConfigList,
      formItemList: this.frozenFormItemList,
      referenceFormItemList: this.frozenReferenceFormItemList,
      externalData: this.frozenExternalData,
      isClearSpecifiedAttr: this.isClearSpecifiedAttr,
      isClearEchoFailedDefaultValue: true,
      isCustomValue: true,
      showStatusIcon: false,
      readonly: this.readonly,
      disabled: this.disabled,
      mode: 'read'
    };
  },
  data() {
    return {
      isReady: false,
      loading: false,
      filterComponentList: ['formtableselector', 'formtableinputer', 'formsubassembly', 'formupload', 'formcube', 'formtable', 'formresoureces', 'formprotocol'], //过滤不参与规则的组件
      tablePageConfig: { //table分页配置
        currentPage: 1,
        pageSize: 5,
        rowNum: 0,
        pageSizeOpts: [5, 10, 15, 20, 50, 100],
        defaultShowSize: 5
      },
      theadList: [],
      tbodyList: [],
      validateMap: {},
      reactionValuesMap: {}, // { extraUuid: { uuid: value } }
      pendingReactionValuesMap: {}, // 未显示单元格发生联动前的依赖值，翻页挂载后再更新为最新值
      clonedExtrasMap: {},
      isSelectAllCurrentPage: false,
      selectedCurrentPageMap: {}
    };
  },
  beforeCreate() {},
  created() {
    if (this.mode !== 'edit') {
      this.init();
    }
    this.reactionWatch();
  },
  beforeMount() {},
  mounted() {
    this.$nextTick(() => {
      //避免初始化数据，联动过滤清空表格内数据
      this.isReady = true;
    });
  },
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    reactionWatch: ColumnItemMixin.methods.reactionWatch,
    handleSelectedRow(isSelected, row) {
      this.$set(this.selectedCurrentPageMap, row.uuid, isSelected);
      const findSelectedList = this.pagedTbodyList.filter(d => this.selectedCurrentPageMap[d.uuid]);
      if (findSelectedList.length === this.pagedTbodyList.length) {
        this.isSelectAllCurrentPage = true;
      } else {
        this.isSelectAllCurrentPage = false;
      }
    },
    selectAllCurrentPage(selectedAll) {
      if (selectedAll) {
        this.pagedTbodyList.forEach((row) => {
          this.selectedCurrentPageMap[row.uuid] = true;
        });
      } else {
        this.selectedCurrentPageMap = {};
      }
    },
    init() {
      if (this.value && this.value instanceof Array && this.value.length > 0) {
        const value = this.$utils.deepClone(this.value);
        const dataColumns = [...this.config.dataConfig];
        const referenceFormItem = this.effectiveReferenceFormItemList.find(item => item.uuid === this.formItem.uuid);
        (referenceFormItem?.config?.dataConfig || []).forEach(column => {
          if (!dataColumns.some(item => item.uuid === column.uuid)) {
            dataColumns.push(column);
          }
        });
        // 仅清理当前场景和主场景都不存在的列，保留其他场景的已有数据。
        for (let i = value.length - 1; i >= 0; i--) {
          const element = value[i];
          for (let key in element) {
            if (key != 'uuid' && !dataColumns.find(d => d.uuid === key)) {
              let findKey = dataColumns.find(d => d.key === key);
              if (findKey) {
                //根据uuid不存在时根据key取值
                this.$set(element, findKey.uuid, element[key]);
              }
              this.$delete(element, key);
            }
          }
          let hasCol = false;
          for (let key in element) {
            if (key != 'uuid') {
              hasCol = true;
              break;
            }
          }
          if (!hasCol && !this.nestedSelectorColumns.length) {
            value.splice(i, 1);
          }
        }
        if (value.length > 0) {
          this.tbodyList.push(...value);
        }
      } else if (this.config.lineNumber) {
        //默认展示行
        for (let i = 0; i < this.config.lineNumber; i++) {
          this.addData();
        }
      }
    },
    deleteItem(row) {
      const findIndex = this.tbodyList.findIndex(d => d.uuid === row.uuid);
      this.tbodyList.splice(findIndex, 1);
      if (!this.pagedTbodyList.length && this.tablePageConfig.currentPage > 1) {
        this.tablePageConfig.currentPage -= 1;
      }
    },
    addRow(index) {
      const data = { uuid: this.$utils.setUuid() };
      this.config.dataConfig.forEach(d => {
        data[d.uuid] = (d.config && d.config.defaultValue) || null;
      });
      this.tbodyList.splice(index + 1, 0, data);
    },
    removeSelectedItem() {
      for (const key in this.selectedCurrentPageMap) {
        if (this.selectedCurrentPageMap[key]) {
          const findIndex = this.tbodyList.findIndex(d => d.uuid === key);
          if (findIndex !== -1) {
            this.tbodyList.splice(findIndex, 1);
            this.$delete(this.selectedCurrentPageMap, key);
          }
        }
      }
      if (!this.pagedTbodyList.length && this.tablePageConfig.currentPage > 1) {
        this.tablePageConfig.currentPage -= 1;
      }
      if (this.isSelectAllCurrentPage) {
        this.isSelectAllCurrentPage = false;
      }
    },
    addData() {
      const data = { uuid: this.$utils.setUuid() };
      this.config.dataConfig.forEach(d => {
        data[d.uuid] = (d.config && d.config.defaultValue) || null;
      });
      this.tbodyList.unshift(data);
    },
    validConfig() {
      const errorList = [];
      if (!this.config.dataConfig || this.config.dataConfig.length == 0) {
        errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseadd', { target: this.$t('page.thead') }) });
      } else {
        let isKey = true;
        this.config.dataConfig.forEach(element => {
          const config = element.config;
          if (this.$utils.isEmpty(element.key)) {
            isKey = false;
          }
          if (['formselect', 'formradio', 'formcheckbox'].includes(element.handler)) {
            if (config.dataSource === 'static' && (!config.dataList || config.dataList.filter(d => d.value).length === 0)) {
              errorList.push({ field: 'dataConfig', error: this.$t('form.validate.leastonetarget', { target: this.$t('page.staticdatasource') }) });
            } else if (config.dataSource === 'matrix') {
              if (!config.matrixUuid) {
                errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseselect', { target: this.$t('page.matrix') }) });
              }
              if (!config.mapping.value) {
                errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseselect', { target: this.$t('term.framework.valfieldmapping') }) });
              }
              if (!config.mapping.text) {
                errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseselect', { target: this.$t('term.framework.showtextfieldmapping') }) });
              }
            } else if (config.dataSource === 'formtableinputer') {
              //选择表单输入组件
              let findItem = this.formItemList.find(item => item.uuid === config.formtableinputerUuid);
              if (!findItem) {
                errorList.push({ field: 'dataConfig', error: this.$t('page.columndatasourcedeleted', { label: element.label }) });
              } else {
                if (findItem.config && findItem.config.dataConfig) {
                  let isValidMapping = true;
                  const valueUuid = config.mapping.value.split('##')[0];
                  const textUuid = config.mapping.text.split('##')[0];
                  if (!findItem.config.dataConfig.find(d => d.uuid === valueUuid)) {
                    isValidMapping = false;
                  }
                  if (!findItem.config.dataConfig.find(d => d.uuid === textUuid)) {
                    isValidMapping = false;
                  }
                  if (!isValidMapping) {
                    errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseselect', { target: `${element.label}${this.$t('page.colon')}${this.$t('page.fieldmapping')}` }) });
                  }
                }
              }
            }
          } else if (['formdate', 'formtime'].includes(element.handler)) {
            if (!config.format) {
              errorList.push({ field: 'dataConfig', error: this.$t('form.placeholder.pleaseselect', { target: this.$t('page.format') }) });
            }
          }
          const extendDefinition = FORMITEMS.find(item => item.handler === element.handler && item.supportTableInputer);
          if (extendDefinition?.validTableInputerConfig) {
            const extendErrorList = extendDefinition.validTableInputerConfig({
              formItem: element,
              formItemList: [...this.config.dataConfig, ...this.effectiveReferenceFormItemList]
            }) || [];
            extendErrorList.forEach(error => {
              errorList.push({ field: 'dataConfig', error: `【${element.label}】${error.error}` });
            });
          }
        });
        if (!isKey) {
          errorList.push({ field: 'dataConfig', error: this.$t('form.validate.required', { target: this.$t('term.framework.compkeyname') }) });
        }
      }
      return errorList;
    },
    async validData() {
      if (this.nestedSelectorColumns.length) await this.$nextTick();
      // 单元格仅更新当前页样式；父表统一返回所有行的校验结果，避免重复或漏掉未挂载的记录。
      for (const name of Object.keys(this.$refs || {})) {
        if (name.startsWith('formitem_')) {
          const item = Array.isArray(this.$refs[name]) ? this.$refs[name][0] : this.$refs[name];
          if (item) await item.validData();
        }
      }
      const nestedErrors = this.validNestedSelectors();
      Object.values(this.nestedSelectorStates).forEach(state => {
        state.validationErrors = nestedErrors.filter(error => error.rowUuid === state.row.uuid && error.attrUuid === state.column.uuid);
      });
      return [...this.validTbodyList(), ...this.validAttrUnique(), ...nestedErrors];
    },
    validAttrUnique() {
      // 校验属性是否唯一
      let errorList = [];
      let { uniqueRuleConfig = [], dataConfig = [] } = this.config || {};
      dataConfig = dataConfig.filter(column => column.handler !== 'formtableselector');
      uniqueRuleConfig = uniqueRuleConfig.filter(uuid => dataConfig.some(column => column.uuid === uuid));
      if (uniqueRuleConfig.length == 0) {
        //如果存在设置唯一标识的字段则校验是否重复
        const uniqueRuleList = dataConfig.filter(v => v.config && v.config['isUnique']);
        if (!this.$utils.isEmpty(uniqueRuleList)) {
          let existMap = {};
          this.tbodyList.forEach((row, index) => {
            const pageCount = Math.ceil((index + 1) / this.tablePageConfig.pageSize);
            if (!this.$utils.isEmpty(row)) {
              Object.keys(row).forEach(key => {
                const findUnunique = uniqueRuleList.find(d => d.uuid === key);
                let value = row[key];
                if (!this.$utils.isEmpty(value)) {
                  if (Array.isArray(value)) {
                    value = this.$utils.mapArray(value, 'text').join('_');
                  } else if (typeof value === 'object') {
                    value = value['text'];
                  }
                  if (findUnunique) {
                    if (existMap[key] && existMap[key].includes(value)) {
                      let findItem = errorList.find(d => d.attrUuid === key);
                      if (findItem && !findItem.errorPageList.find(d => d === pageCount)) {
                        findItem.errorPageList.push(pageCount);
                        findItem.errorPageList = findItem.errorPageList.sort(this.$utils.sortNumber());
                        findItem.error = this.$t('page.attrmustbeunique', { label: this.formItem.label, page: findItem.errorPageList.join(','), attr: findUnunique.label });
                      } else {
                        errorList.push({ uuid: this.formItem.uuid, attrUuid: key, errorPageList: [pageCount], error: this.$t('page.attrmustbeunique', { label: this.formItem.label, page: pageCount, attr: findUnunique.label }) });
                      }
                    } else {
                      existMap[key] = existMap[key] ? [...existMap[key], value] : [value];
                    }
                  }
                }
              });
            }
          });
        }
        return errorList;
      } else {
        //组合属性是否唯一
        let attrLabel = dataConfig
          .filter(v => v['uuid'] && uniqueRuleConfig.includes(v['uuid']) && v.label)
          .map(item => item.label)
          .join(',');
        let tempValue = '';
        let existList = [];
        this.tbodyList.forEach((row, index) => {
          const pageCount = Math.ceil((index + 1) / this.tablePageConfig.pageSize);
          if (!this.$utils.isEmpty(row)) {
            tempValue = '';
            Object.keys(row).forEach((key, index) => {
              if (uniqueRuleConfig.includes(key) && row[key]) {
                tempValue += `${JSON.stringify(row[key])}${index < uniqueRuleConfig.length - 1 ? '_' : ''}`;
              }
            });
            if (tempValue) {
              if (existList.includes(tempValue)) {
                let findItem = errorList.find(d => d.uuid === uniqueRuleConfig[0]);
                if (findItem && !findItem.errorPageList.find(d => d === pageCount)) {
                  findItem.errorPageList.push(pageCount);
                  findItem.errorPageList = findItem.errorPageList.sort(this.$utils.sortNumber());
                  findItem.error = this.$t('page.attrmustbeunique', { label: this.formItem.label, page: findItem.errorPageList.join(','), attr: attrLabel });
                } else {
                  errorList.push({ uuid: uniqueRuleConfig[0], errorPageList: [pageCount], error: this.$t('page.attrmustbeunique', { label: this.formItem.label, page: pageCount, attr: attrLabel }) });
                }
              } else {
                existList.push(tempValue);
              }
            }
          }
        });
        return errorList;
      }
    },
    changeRow(rowData) {
      const nestedKey = rowData.row?.uuid + '_' + rowData.extraUuid;
      if (this.nestedSelectorStates[nestedKey]) {
        this.applyNestedValue(nestedKey, rowData.value, rowData.valueSource || (rowData.value == null ? 'clear' : 'external'));
        return;
      }
      const { value, extraUuid = '', row = {} } = rowData || {};
      if (!this.$utils.isSame(value, row[extraUuid])) {
        if (!row.hasOwnProperty(extraUuid)) {
          this.$set(row, extraUuid, value); // 修复条件赋值不生效问题
        } else {
          row[extraUuid] = value;
        }
      }
    },
    getCurrentRowData(currentRowData) {
      const { reactionData = {}, rowData = {} } = currentRowData || {};
      this.$nextTick(() => {
        if (reactionData) {
          Object.assign(rowData, reactionData);
        }
      });
    },
    changeCurrent(currentPage) {
      this.tablePageConfig.currentPage = currentPage;
      if (!this.readonly && !this.disabled) {
        this.$nextTick(() => {
          this.validData();
        });
      }
    },
    changePageSize(pageSize) {
      this.tablePageConfig.currentPage = 1;
      this.tablePageConfig.pageSize = pageSize;
    },
    validTbodyList() { //验证表格数据
      let errorList = [];
      if (!this.readonly && !this.disabled && !this.$utils.isEmpty(this.tbodyList)) {
        this.tbodyList.forEach((row, index) => {
          const pageCount = Math.ceil((index + 1) / this.tablePageConfig.pageSize);
          const data = Object.assign({}, this.formData || {}, row);
          this.theadList.forEach(th => {
            errorList = this.getErrorList(row, data, pageCount, th, errorList);
          });
          //内嵌table
          Object.keys(row).forEach(key => {
            const findThead = this.theadList.find(th => th.key === key);
            if (findThead && !this.nestedSelectorColumns.some(column => column.uuid === key) && findThead.config && findThead.config.saveData !== false && !this.$utils.isEmpty(findThead.config.dataConfig)) {
              if (!this.$utils.isEmpty(row[key])) {
                for (let i = 0; i < row[key].length; i++) {
                  let item = row[key][i];
                  findThead.config.dataConfig.forEach(dc => {
                    const dValue = Object.assign({}, data, item);
                    const dcItem = {
                      key: dc.uuid,
                      title: dc.label,
                      reaction: dc.reaction
                    };
                    errorList = this.getErrorList(item, dValue, pageCount, dcItem, errorList);
                  });
                }
              }
            }
          });
        });
      }
      return errorList;
    },
    getErrorList(row, data, pageCount, th, defaultErrorList) { //获取校验错误列表
      if (this.nestedSelectorColumns.some(column => column.uuid === th.key)) return defaultErrorList || [];
      const key = th.key;
      const reactionValid = this.validReaction(th.reaction, data);
      let isValid = true;
      let errorList = defaultErrorList || [];
      if (!reactionValid.isDisable && this.validateMap && this.validateMap[key]) {
        const validateList = this.validateMap[key].validateList;
        if (!this.$utils.isEmpty(validateList)) {
          const required = validateList.some(rule => rule === 'required' || rule?.name === 'required' || rule?.required === true);
          // 必填下拉框清空后，单选返回空对象，多选返回空数组，均按未填写处理。
          const empty = required && this.validateMap[key].handler === 'formselect'
            ? this.$utils.isEmpty(row[key])
            : row[key] == null || row[key] === '' || (Array.isArray(row[key]) && row[key].length === 0);
          isValid = empty ? !required : this.$utils.validParamValue(row[key], validateList);
        }
      }
      if (!isValid || (this.$utils.isEmpty(row[th.key]) && reactionValid.isRequired)) {
        let findItem = errorList.find(d => d.attrUuid === th.key);
        if (!findItem) {
          errorList.push({
            errorPageList: [pageCount],
            label: th.title,
            uuid: this.formItem.key,
            attrUuid: th.key,
            error: this.$t('page.fieldcompleterequired', { label: this.formItem.label, page: pageCount, attr: th.title })
          });
        } else {
          if (!findItem.errorPageList.find(d => d === pageCount)) {
            findItem.errorPageList.push(pageCount);
            findItem.errorPageList = findItem.errorPageList.sort(this.$utils.sortNumber());
            findItem.error = this.$t('page.fieldcompleterequired', { label: this.formItem.label, page: findItem.errorPageList.join(','), attr: th.title });
          }
        }
      }
      return errorList;
    },
    isValidRegex(regexString) { //判断正则表达式是否合法
      try {
        new RegExp(regexString);
        return true;
      } catch (error) {
        return false;
      }
    },
    validReaction(reaction, formData) { //联动规则必填校验
      let reactionMap = {
        mask: false,
        hide: false,
        readonly: false,
        disable: false
      };
      let isRequired = false;
      let isDisable = false;
      if (!this.$utils.isEmpty(reaction)) {
        for (let key in reaction) {
          const reactionObj = reaction[key];
          if (!this.$utils.isEmpty(reactionObj)) {
            const result = this.executeReaction(reactionObj, formData, {}, reaction);
            if (reactionMap.hasOwnProperty(key)) {
              reactionMap[key] = result;
            }
            if (key === 'required') {
              isRequired = result;
            }
          }
        }
        // 当 mask、hide、readonly、disable 中任意一个为 true 时，设置 isDisable 为 true，isRequired 为 false
        for (let key in reactionMap) {
          if (reactionMap[key]) {
            isDisable = true;
            break;
          }
        }
      }
      // 当 isDisable 为 true 时，不用校验必填，设置 isRequired 为 false,
      if (isDisable) {
        isRequired = false;
      }
      return {
        isDisable: isDisable,
        isRequired: isRequired
      };
    },
    getValidateList(d) { //获取组件的基础校验规则
      if (d.handler === 'formtableselector' && d.config.saveData === false) return;
      let validateList = [];
      if (d.config.isRequired) {
        validateList.push('required');
      }
      if (!this.readonly && !this.disabled) {
        if (!this.$utils.isEmpty(d.config.validate)) {
          validateList.push(d.config.validate);
        }
        if (!this.$utils.isEmpty(d.config.regex) && this.isValidRegex(d.config.regex)) {
          let findRegex = validateList.find(item => item && item.name === 'regex');
          if (findRegex) {
            this.$set(findRegex, 'pattern', d.config.regex);
            this.$set(findRegex, 'message', d.config.regexMessage);
          } else {
            validateList.push({
              name: 'regex',
              pattern: d.config.regex,
              message: d.config.regexMessage
            });
          }
        }
        if (!this.$utils.isEmpty(validateList)) {
          this.validateMap[d.uuid] = {
            handler: d.handler, // 区分下拉框，保留其他列的空值判断逻辑
            label: d.label,
            validateList: validateList
          };
        }
      }
    }
  },
  filter: {},
  computed: {
    config() {
      return this.formItem?.config || {};
    },
    getReactionValueData() {
      return (extra, row) => this.pendingReactionValuesMap[`${row.uuid}_${extra.uuid}`] || this.reactionValuesMap[extra.uuid];
    },
    getReactionData() {
      return (extra, row) => {
        if (!extra || !row) return {};
        const deps = this.reactionDepsMap[extra.uuid] || [];
        if (!deps.length) return {};
        const result = {};
        const reactionValueData = this.getReactionValueData(extra, row) || {};
        deps.forEach(uuid => {
          result[uuid] = this.formData.hasOwnProperty(uuid)
            ? reactionValueData[uuid]
            : row[uuid];
        });
        return result;
      };
    },
    getExpressionData() {
      return (extra) => {
        const { handler, config = {} } = extra || {};
        const { expression } = config || {};
        let resultData = {};
        if (handler === 'formexpression') {
          resultData = this.handleExpressionData({expression: expression, formData: this.formData});
        }
        return resultData;
      };
    },
    frozenFormItemList() {
      return Object.freeze([...this.formItemList || []]); // 解构不影响原数据
    },
    frozenReferenceFormItemList() {
      return Object.freeze([...this.effectiveReferenceFormItemList]);
    },
    effectiveReferenceFormItemList() {
      return this.referenceFormItemList && this.referenceFormItemList.length
        ? this.referenceFormItemList
        : (this.formItemList || []);
    },
    frozenExtraFormItemList() {
      return Object.freeze([...this.dataConfigList || []]);
    },
    frozenExtendConfigList() {
      return Object.freeze([...this.extendConfigList || []]);
    },
    frozenExternalData() {
      return Object.freeze({ ...this.externalData || {} });
    },
    isShowDeleteBtn() {
      if (this.isSelectAllCurrentPage) {
        return true;
      } else if (!this.$utils.isEmpty(this.selectedCurrentPageMap)) {
        for (let key in this.selectedCurrentPageMap) {
          if (this.selectedCurrentPageMap[key]) {
            return true;
          }
        }
      }
      return false;
    },
    reactionDepsMap() {
      let map = {};
      this.extraList.forEach(extra => {
        if (extra?.uuid) {
          map[extra.uuid] = [];
        }
        const reactionValue = extra.reaction || {};
        for (const action in reactionValue) {
          const reaction = reactionValue[action];
          if (this.$utils.isEmpty(reaction)) continue;
          if (action !== 'filter') {
            let ruleList = [];
            if (Array.isArray(reaction)) {
              ruleList = reaction;
            } else {
              ruleList.push(reaction);
            }
            ruleList.forEach(item => {
              (item.conditionGroupList || []).forEach(group => {
                (group.conditionList || []).forEach(cond => {
                  const uuid = (cond.formItemUuid || '').split('#')[0];
                  if (uuid) {
                    map[extra.uuid].push(uuid);
                  }
                });
              });
              // 处理动态值
              if (item.type === 'dynamic') {
                const valueUuid = (item.value || '').split('#')[0];
                map[extra.uuid].push(valueUuid);
              }
            });
          } else {
            (reaction.ruleList || []).forEach(rule => {
              const uuid = (rule.formItemUuid || '').split('#')[0];
              if (uuid) {
                map[extra.uuid].push(uuid);
              }
            });
          }
        }
        const {dataConfig = []} = extra.config || {};
        if (dataConfig.length > 0) {
          dataConfig.forEach(d => {
            const innerReactionValue = d.reaction || {};
            for (const action in innerReactionValue) {
              const reactionRule = innerReactionValue[action];
              if (!reactionRule) continue;
              if (action !== 'filter') {
                let ruleList = [];
                if (Array.isArray(reactionRule)) {
                  ruleList = reactionRule;
                } else {
                  ruleList.push(reactionRule);
                }
                ruleList.forEach(item => {
                  (item.conditionGroupList || []).forEach(group => {
                    (group.conditionList || []).forEach(cond => {
                      const uuid = (cond.formItemUuid || '').split('#')[0];
                      if (uuid) {
                        map[extra.uuid].push(uuid);
                      }
                    });
                  });
                  // 处理动态值
                  if (item.type === 'dynamic') {
                    const valueUuid = (item.value || '').split('#')[0];
                    map[extra.uuid].push(valueUuid);
                  }
                });
              } else {
                (reactionRule.ruleList || []).forEach(rule => {
                  const uuid = (rule.formItemUuid || '').split('#')[0];
                  if (uuid) {
                    map[extra.uuid].push(uuid);
                  }
                });
              }
            }
          });
        }
        // 处理下拉组件表格依赖
        if (extra?.config?.dataSource && extra?.config?.dataSource === 'formtableinputer' && extra.config.formtableinputerUuid) {
          map[extra.uuid].push(extra.config.formtableinputerUuid);
        }
      });
      return map;
    },
    hasDelete() {
      return this.theadList.find(d => d.key === 'delete');
    },
    hasDragColumn() {
      return this.theadList.find(d => d.key === 'drag');
    },
    hasColumn() {
      if (this.mode != 'edit' && this.mode != 'editSubform' && this.config.dataConfig && this.config.dataConfig.length > 0) {
        return true;
      }
      return false;
    },
    extraList() {
      const list = this.$utils.deepClone(this.config.dataConfig.filter(d => d.isPC));
      return Object.freeze(list); // 浅冻结
    },
    dataConfigList() {
      // 表头配置列：PC端隐藏列需存配置，供过滤使用
      const list = this.$utils.deepClone(this.config.dataConfig);
      return Object.freeze(list);
    },
    canAdd() {
      return !this.config.hasOwnProperty('isCanAdd') || this.config.isCanAdd;
    },
    canShowImportExportBtn() {
      return !this.config.hasOwnProperty('isShowImportExportBtn') || this.config.isShowImportExportBtn;
    },
    showTable() {
      const { hideHeaderWhenDataEmpty = false } = this.config || {};
      const tbodyList = this.tbodyList || [];
      return hideHeaderWhenDataEmpty ? tbodyList.length > 0 : true;
    },
    pagedTbodyList: {
      get() {
        this.tablePageConfig.rowNum = this.tbodyList.length;
        const start = (this.tablePageConfig.currentPage - 1) * this.tablePageConfig.pageSize;
        const end = start + this.tablePageConfig.pageSize;
        if (this.tbodyList.length <= start) {
          return [];
        }
        return this.tbodyList.slice(start, end);
      },
      set(newPageList) {
        const start = (this.tablePageConfig.currentPage - 1) * this.tablePageConfig.pageSize;
        for (let i = 0; i < newPageList.length; i++) {
          this.$set(this.tbodyList, start + i, newPageList[i]);
        }
      }
    }
  },
  watch: {
    // 不立即执行，保留首次加载时由 init 创建的默认行；后续仅同步外部空值。
    value: {
      handler(val) {
        if (!this.$utils.isEmpty(val)) return;
        // 外部联动清空时同步内部数据，不重新初始化默认行，避免旧值再次写回。

        if (this.tbodyList.length) {
          this.tbodyList = []; // 已为空时不再替换数组，避免 tbodyList 回写空数组后反复触发更新。
        }
        // 原有行已移除，分页及勾选状态也需复位，避免新增数据后仍停在旧页码。
        this.tablePageConfig.currentPage = 1;
        this.tablePageConfig.rowNum = 0;
        this.selectedCurrentPageMap = {};
        this.isSelectAllCurrentPage = false;
        // 丢弃未显示单元格的旧联动快照，防止后续继续使用已删除行的状态。
        this.pendingReactionValuesMap = {};
      },
      deep: true
    },
    'config.dataConfig': {
      handler: function(val) {
        this.theadList = [];
        this.validateMap = {};
        if (!this.disabled && !this.readonly) {
          if (this.config.isCanDrag) {
            this.theadList.push({ key: 'drag', title: this.$t('page.dragrow') });
          }
          if (!this.config.hasOwnProperty('isCanAdd') || this.config.isCanAdd) {
            this.theadList.push({ key: 'delete', title: this.$t('page.action') });
            this.theadList.push({ key: 'selection' });
          }
        }
        if (this.config.isShowNumber) {
          this.theadList.push({ key: 'number', title: this.$t('page.ordernumber') });
        }
        this.config.dataConfig.forEach(d => {
          if (d.isPC) {
            let item = {
              key: d.uuid,
              title: d.label,
              reaction: d.reaction,
              config: d.config || {},
              enName: d.key
            };
            if (d.config) {
              if (d.config.isRequired) {
                this.$set(item, 'isRequired', true);
              }
              this.getValidateList(d);
              if (d.config.saveData !== false && !this.$utils.isEmpty(d.config.dataConfig)) {
                d.config.dataConfig.forEach(c => {
                  if (c.config) {
                    this.getValidateList(c);
                  }
                });
              }
            }
            this.theadList.push(item);
          }
        });
        this.$emit('resize');
      },
      deep: true,
      immediate: true
    },
    tbodyList: {
      handler: function(val) {
        this.setValue(val);
      },
      deep: true,
      immediate: true
    }
  }
};
</script>
<style lang="less" scoped>
.forminputtable-upload {
  ::v-deep .ivu-upload-drag {
    border: none;
    background: transparent;
  }
}
.form-item-width {
  min-width: 130px;
}
::v-deep .tstable-container, .table-container {
  overflow-x: scroll;
  width: 100%;
}
</style>
