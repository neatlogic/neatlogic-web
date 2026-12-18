<template>
  <div class="form-li">
    <span v-if="readonly" :class="[readonlyClass, readonlyTextHighlightClass]" :title="readonlyTitle">
      <template v-if="type && type.indexOf('range')>=0 && (currentValue instanceof Array)"> {{ currentValue[0] }} - {{ currentValue[1] }}</template>
      <template v-else> {{ currentValue || '-' }}</template>
    </span>
    <div
      v-else
      :class="borderClass"
      :style="getStyle"
    >
      <component
        :is="isExplicitTimeRequired ? 'ExplicitTimeDatePicker' : 'DatePicker'"
        v-if="type != 'time' && type != 'timerange'"
        v-model="currentValue"
        v-bind="isExplicitTimeRequired ? {beforeConfirm: beforeTimeConfirm, timeRequiredMessage: isTimePending ? validMesage : '', onTimePanelOpen: clearTimeRequiredMessage} : {}"
        style="width:100%"
        :placement="placement"
        :class="getClass"
        :type="type"
        :format="getPickerFormat"
        :readonly="readonly"
        :disabled="disabled"
        :size="size"
        :multiple="currentMultiple"
        :placeholder="getPlaceholder"
        :clearable="getClearable"
        :split-panels="splitPanels"
        :transfer="transfer"
        :editable="false"
        :options="getDateOptions()"
        :confirm="confirm"
        :open="open"
        :time-picker-options="getTimeDisabledList(value)"
        @on-change="onChangeValue"
        @on-ok="onOk"
        @on-clear="onClear"
        @on-clickoutside="onClickoutside"
      >
        <slot></slot>
      </component>
      <TimePicker
        v-else
        v-model="currentValue"
        v-bind="options"
        style="width:100%"
        :separator="separator"
        :placement="placement"
        :class="getClass"
        :type="type"
        :format="getFormat"
        :readonly="readonly"
        :disabled="disabled"
        :size="size"
        :placeholder="getPlaceholder"
        :split-panels="splitPanels"
        :clearable="getClearable"
        :transfer="transfer"
        :editable="false"
        :confirm="confirm"
        :open="open"
        @on-change="onChangeValue"
        @on-ok="onOk"
        @on-clickoutside="onClickoutside"
        @on-clear="onClear"
      >
        <slot></slot>
      </TimePicker>
      <div v-if="desc && !descType && !validMesage" class="text-tip tips">{{ desc }}</div>
      <Alert v-else-if="desc && descType" :type="descType">{{ desc }}</Alert>
      <transition name="fade">
        <slot name="validMessage">
          <span
            v-if="validMesage != ''"
            class="form-error-tip"
            :title="validMesage"
            v-html="validMesage"
          ></span>
        </slot>
      </transition>
    </div>
  </div>
</template>
<script>
// 局部继承原日期选择器，补充确认前校验与面板内提示，不修改全局组件。
import Vue from 'vue';
import DatePicker from 'neatlogic-ui/iview/components/date-picker';
import { parseDate } from 'neatlogic-ui/iview/components/date-picker/util';
import TsFormDatePickerStateMixin from '@/resources/page-state/mixins/form/ts-form-date-picker-state-mixin.js';
import formMixins from '@/resources/mixins/formMixins.js';
import formScrollMixins from '@/resources/mixins/formScrollMixins.js';

const CalendarPicker = Vue.extend(DatePicker);
// 复用原面板的渲染和事件，在其内容下方显示提示，避免被 transfer 弹层遮住。
const DatePanel = Vue.extend(CalendarPicker.options.components.DatePickerPanel);

export default {
  name: 'TsFormDatePicker',
  tagComponent: 'TsForm',
  components: {
    ExplicitTimeDatePicker: {
      components: {
        DatePickerPanel: {
          extends: DatePanel,
          props: { timeRequiredMessage: String, onTimePanelOpen: Function },
          methods: {
            handleToggleTime() {
              // 点击“选择时间”时清除提示，切换面板本身不代表已经选择了时间。
              DatePanel.options.methods.handleToggleTime.call(this);
              if (this.currentView === 'time' && this.onTimePanelOpen) {
                this.onTimePanelOpen();
              }
            }
          },
          render(h) {
            // clearfix 包住原面板的浮动内容，提示使用 base.md 中已有的通用样式。
            return h('div', [
              h('div', { class: 'clearfix' }, [DatePanel.options.render.call(this, h)]),
              this.timeRequiredMessage ? h('div', { class: 'text-error tips pl-sm pr-sm pb-sm', attrs: { role: 'alert' } }, this.timeRequiredMessage) : null
            ]);
          }
        }
      },
      extends: CalendarPicker,
      props: { beforeConfirm: Function, timeRequiredMessage: String, onTimePanelOpen: Function },
      methods: {
        onPickSuccess() {
          // on-ok 在关闭后触发，因此必须在原确认方法之前拦截未选时间的值。
          if (this.beforeConfirm && !this.beforeConfirm()) {
            return;
          }
          CalendarPicker.options.methods.onPickSuccess.call(this);
        }
      },
      computed: {
        ownPickerProps() {
          // 保留禁用日期等原面板配置，传递时间校验提示及打开时间面板的回调。
          return { ...CalendarPicker.options.computed.ownPickerProps.call(this), timeRequiredMessage: this.timeRequiredMessage, onTimePanelOpen: this.onTimePanelOpen };
        }
      },
      watch: {
        timeRequiredMessage() {
          // 提示出现或消失会改变面板高度，重新定位以兼容向上展开和窗口边界。
          if (this.visible) {
            this.$nextTick(this.updatePopper);
          }
        }
      }
    }
  },
  mixins: [TsFormDatePickerStateMixin, formMixins, formScrollMixins],
  model: {
    prop: 'value',
    event: 'change'
  },
  props: {
    type: String, // text textarea  number   select   dynamicSelect  radio  checkbox  date time  timerange
    name: String,
    format: String, //yyyy-MM-dd HH:mm
    requireExplicitTime: { // 表单日期时间组件按需开启，其他调用方保持原行为。
      type: Boolean,
      default: false
    },
    multiple: {
      //默认为false  是否可以选择多个日期
      type: Boolean,
      default: false
    },
    clearable: {
      type: Boolean,
      default: true
    },
    value: {
      //默认值
      default: function() {
        if (this.type == 'datetimerange' || this.type == 'timerange' || this.multiple == true) {
          return new Array();
        } else {
          return '';
        }
      }
    },
    placeholder: String,
    valueType: {
      //最终获取到的value值是否是时间戳
      type: String,
      default: 'normal' // normal timestamp  format
    },
    splitPanels: {
      //range时的联动
      type: Boolean,
      default: false
    },
    transfer: Boolean, //设置transfer的值
    border: String, //控件的样式 border bottom none
    onBlur: Function, //失去焦点时触发
    onFocus: Function, //获取焦点时触发
    onChange: Function, //改变时触发
    isChangeWrite: {
      //赋值时，是否需要出发on-change事件
      type: Boolean,
      default: true
    },
    scrollParent: [Object, String],
    options: [Object], //选择器额外配置，比如不可选日期与快捷选项，具体项详见下表 1、不可选  disabledDate：Funtion（value）{return Boolean}  2、shortcuts ：[{text:string, value:function(){return value}，onClick :function(){}}]
    confirm: {
      //是否显示底部控制栏
      type: Boolean,
      default: false
    },
    open: {
      //手动控制时间选择器的显示状态，true 为显示，false 为收起。
      type: Boolean,
      default: null
    },
    separator: {
      //分隔符
      type: String,
      default: '-'          
    },
    placement: {
      type: String,
      default: 'bottom-start'      
    },
    timePickerOptions: { //设置时间参数
      type: Object,
      default: null
    },
    selectableRange: {//设置不可选时间范围（0表示不限制），例子：选择范围5分钟之后：selectableRange: () => { const now = new Date().getTime(); return [now + 5 * 60 * 1000, 0];}
      type: Function,
      default: null
    }
  },
  data() {
    let _this = this;
    let value = _this.getCurrentValue();
    return {
      currentMultiple: value.multiple,
      validMesage: _this.errorMessage || '',
      currentValidList: _this.filterValid(_this.validateList) || [],
      currentValue: value.value,
      // 完整回填值（包括午夜）有效，日期单独值必须由用户补选时间。
      explicitTimeSelected: this.hasExplicitTime(this.value),
      readonlyTitle: null,
      currentValidMesage: '',
      isValidPass: true
    };
  },
  mounted() {
    this.readonly && this.initReadolyTitle();
  },
  beforeDestroy() {},
  methods: {
    hasExplicitTime(value) {
      // 判断外部值是否包含时间；用户选择产生的 Date 由事件来源单独记录状态。
      return value instanceof Date || typeof value == 'number' || (typeof value == 'string' && / \d{2}:\d{2}$/.test(value));
    },
    getExplicitDate(value) {
      // 按现有格式解析，避免 yyyyMMdd 被原生 Date 当作无效日期或时间戳。
      if (!value && value !== 0) {
        return null;
      }
      if (value instanceof Date || typeof value == 'number') {
        return new Date(value);
      }
      const format = this.hasExplicitTime(value) ? this.getFormat : this.getFormat.split(' ')[0];
      return parseDate(value, format);
    },
    beforeTimeConfirm() {
      // 只拦截时间未补全的确认，其他日期校验仍沿用原有触发时机。
      return !this.isTimePending || this.valid();
    },
    clearTimeRequiredMessage() {
      // 开始选择时间时同步清除面板和输入框提示，再次确认仍会校验时间是否已选。
      if (this.isTimePending) {
        this.validMesage = '';
      }
    },
    valid(val, isForm) {
      // 时间完整性优先于日期范围校验；只读、禁用组件遵循原有豁免规则。
      if (this.isTimePending && !this.readonly && !this.disabled) {
        this.validMesage = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.time')});
        this.isValidPass = false;
        return false;
      }
      return formMixins.methods.valid.call(this, val, isForm);
    },
    getCurrentValue: function() {
      let _this = this;
      let format = formatSeting(_this.type, _this.format);
      let valueType = this.valueType;
      let value = null;
      let multiple = _this.multiple;
      // 可编辑的显式时间模式保留 Date，切换三种样式时无需重新解析旧样式字符串。
      if (this.isExplicitTimeRequired && !this.readonly) {
        value = this.getExplicitDate(this.value);
      } else if (typeof _this.value == 'number') {
        value = _this.changeDateFormat(new Date(_this.value), format, true, valueType);
      } else if (_this.value instanceof Array) {
        let arry = [];
        arry = _this.value.map(function(item) {
          if (typeof item == 'number') {
            return _this.changeDateFormat(new Date(item), format, true, valueType);
          } else if (format.indexOf('yyyy') >= 0 && !_this.readonly) {
            return new Date(_this.changeDateFormat(new Date(item), format, true, valueType));
          } else {
            return item;
          }
        });
        value = arry;
      } else {
        value = _this.value;
      }
      if (value instanceof Array) {
        multiple = true;
      }
      return {value: value, multiple: multiple};
    },
    onChangeValue(value, source) {
      let _this = this;
      // 底层通过 date/time 区分选择来源，点击已有的 00 也属于主动选择时间。
      if (this.isExplicitTimeRequired) {
        if (source == 'time') {
          this.explicitTimeSelected = true;
        } else if (source == 'date' && this.currentValue) {
          const previousDate = this.getExplicitDate(this.value);
          if (!previousDate || previousDate.toDateString() != this.currentValue.toDateString()) {
            this.explicitTimeSelected = false;
            const date = new Date(this.currentValue);
            date.setHours(0, 0, 0, 0);
            this.currentValue = date;
          } else if (this.explicitTimeSelected) {
            // 同一天的日历点击也会被底层归零，仅更换日期时才清除已选时间。
            this.currentValue = previousDate;
          }
        }
        this.validMesage = '';
        this.isValidPass = true;
      }
      let time = _this.getFormatValue();

      let isSame = (_this.value == time);
      _this.$emit('update:value', time);
      _this.$emit('change', time);
      if (!(!this.isChangeWrite && isSame)) {
        //改变值时触发on-change事件
        _this.$emit('on-change', time);
      }

      if (!isSame) {
        typeof _this.onChange == 'function' && _this.onChange(time);
        // 选择日期时暂不显示错误或比较完整时间，确认和表单提交时再提示补选。
        if (this.isTimePending) {
          return;
        }
        this.myValid(time);
        if (_this.currentValidList.length > 0) {
          _this.valid(time);
        }
      } else {
        _this.validMesage = '';
        _this.isValidPass = true;
      }
    },
    getFormatValue() {
      let _this = this;
      let format = formatSeting(_this.type, _this.format);
      // 日期单独值只输出当前样式的日期部分，保留竖线样式的紧凑格式约定。
      if (this.isExplicitTimeRequired && !this.explicitTimeSelected) {
        format = format.split(' ')[0];
      }
      if (_this.currentValue instanceof Date) {
        return _this.changeDateFormat(_this.currentValue, format, false, _this.valueType);
      } else if (_this.currentValue instanceof Array) {
        // let valueList = _this.currentValue.filter(item => {
        //   let itemValue = _this.changeDateFormat(item, format, false, _this.valueType);
        //   return itemValue != '';
        // });

        let valueList = [];
        _this.currentValue.forEach(item => {
          let itemValue = _this.changeDateFormat(item, format, false, _this.valueType);
          itemValue != '' && valueList.push(itemValue);
        });
        return valueList.length ? valueList : null;
      } else {
        return _this.currentValue === '' ? null : _this.currentValue;
      }
    },
    onOk() {
      this.$emit('on-ok');
    },
    onClickoutside() {
      // 离开组件关闭面板时校验未补全的时间；面板内部切换不触发此事件。
      if (this.isTimePending) {
        this.valid();
      }
      //点击外部关闭下拉菜单时触发
      this.$emit('on-clickoutside');
    },
    onClear() {
      // 清空后下一次选择日期必须重新选择时间，并移除上次校验提示。
      if (this.isExplicitTimeRequired) {
        this.explicitTimeSelected = false;
        this.validMesage = '';
        this.isValidPass = true;
      }
      this.$emit('change-label', null);
      this.$emit('on-clear');
    },
    initReadolyTitle() {
      let width = this.$el.clientWidth;
      let text_length = 0;
      let str = '';
      if (this.type && this.type.indexOf('range') >= 0 && this.currentValue instanceof Array) {
        str = this.currentValue[0] + ' - ' + this.currentValue[1];
      } else {
        str = this.currentValue || '';
      }
      for (var i = 0; i < str.length; i++) {
        if (str.charCodeAt(i) > 256) {
          text_length = text_length + 1;
        } else {
          text_length = text_length + 0.5;
        }
      }
      this.readonlyTitle = width > text_length * 14 ? null : str;
    },
    //监听父容器滚动时，导致滚出对应的容器的问题
    onScroll: function(event) {
      if (this.$children[0].visible && this.$children[0].$refs.drop) {
        let $contain = event.target;
        let $target = this.$children[0].$refs.drop.$el;
        let targetTop = $target.offsetTop;
        let containTop = $contain.getBoundingClientRect().top;
        if (!(targetTop > containTop + 10 && targetTop < containTop + $contain.clientHeight)) {
          this.$children[0].visible = false;
        }
      }
    },
    changeDateFormat(value, format, isInit, valueType) {
      if (!value) {
        //当value值为空时
        return value;
      }
      let newValue = '';
      let styleType = '-';
      format && format.indexOf('/') >= 0 && (styleType = '/');
      format && format.indexOf('|') >= 0 && (styleType = '');
      if (format.indexOf('yyyy') < 0 && format.indexOf('MM') < 0) {
        //如果format 不含有 年  月 ，直接返回字符串
        // 解决日期格式，格式类型是年份(format='yyyy')，没有返回年份，返回的是Date()类型
        return value;
      }

      if (this.readonly && typeof value == 'string') {
        return value;
      }
      // normal timestamp  format
      if ((format == 'yyyy-MM-dd HH:mm:ss' || format == 'yyyy/MM/dd HH:mm:ss' || valueType == 'timestamp') && !isInit && valueType != 'format') {
        //不是初始化值，并且format完整，直接获取时间戳
        return new Date(value).getTime();
      }
      //初始化  valueType=='format'  格式完整
      value instanceof Number && (value = new Date(value));
      if (this.type && this.type.indexOf('time') != -1 && typeof value == 'string' && (format.indexOf('yyyy') > 0 || format.indexOf('MM') > 0)) {
        //处理当格式是时间的但是用了错的format（比如：yyyy-mm-dd）
        value = new Date(value);
      }
      let arrayFormat = ['yyyy', 'MM', 'dd', 'HH', 'mm', 'ss'];

      if (format.indexOf('yyyy') >= 0) {
        newValue = value.getFullYear();
      }

      if (format.indexOf('MM') >= 0) {
        let mm = value.getMonth() + 1;
        mm < 10 && (mm = '0' + mm);
        newValue = newValue ? newValue + styleType + mm : mm;
      }

      if (format.indexOf('dd') >= 0) {
        let dd = value.getDate();
        dd < 10 && (dd = '0' + dd);
        newValue = newValue ? newValue + styleType + dd : newValue + dd;
      }

      if (format.indexOf('HH') >= 0) {
        let HH = value.getHours();
        HH < 10 && (HH = '0' + HH);
        newValue = newValue ? newValue + ' ' + HH : newValue + HH;
      }

      if (format.indexOf('mm') >= 0) {
        let mm = value.getMinutes();
        mm < 10 && (mm = '0' + mm);
        newValue = format.indexOf('HH') >= 0 ? newValue + ':' + mm : newValue + ' ' + mm;
      }

      if (format.indexOf('ss') >= 0) {
        let ss = value.getSeconds();
        ss < 10 && (ss = '0' + ss);
        newValue = format.indexOf('mm') >= 0 ? newValue + ':' + ss : newValue + ' ' + ss;
      }
      return newValue.toString().trim();
    },
    myValid(value) { //当前组件特殊校验
      let isValid = true;
      if (value && this.selectableRange && typeof this.selectableRange == 'function') {
        let timeList = this.selectableRange();
        if ((timeList[0] && timeList[0] > value) || (timeList[1] && timeList[1] < value)) {
          this.currentValidMesage = this.desc || this.$t('form.placeholder.pleaseselect', {target: this.$t('term.plugin.correcttime')});
          isValid = false;
        }
      }
      //datetimerange类型初始化空数组，必填校验
      if (isValid && Array.isArray(value) && !this.$utils.isEmpty(this.validateList)) {
        let isRequired = false;
        for (let i = 0; i < this.validateList.length; i++) {
          if (typeof this.validateList[i] == 'string') {
            if (this.validateList[i] == 'required') {
              isRequired = true;
            }
          } else if (typeof this.validateList[i] == 'object') {
            if (this.validateList[i].name == 'required') {
              isRequired = true;
            }
          }
        }
        if (isRequired) {
          for (let i = 0; i < value.length; i++) {
            if (!value[i]) {
              isValid = false;
              break;
            }
          }
        }
      }
      return isValid;
    }
  },
  computed: {
    isExplicitTimeRequired() {
      // 仅支持本次表单的单值时分格式，默认关闭且不影响范围、多选及纯日期。
      return this.requireExplicitTime && this.type == 'datetime' && !this.multiple && ['yyyy-MM-dd HH:mm', 'yyyy/MM/dd HH:mm', 'yyyyMMdd HH:mm'].includes(this.getFormat);
    },
    isTimePending() {
      return this.isExplicitTimeRequired && !!this.currentValue && !this.explicitTimeSelected;
    },
    getPickerFormat() {
      // 保持 datetime 面板，仅在时间尚未选择时隐藏输入框中的时分部分。
      return this.isExplicitTimeRequired && !this.explicitTimeSelected ? this.getFormat.split(' ')[0] : this.getFormat;
    },
    getFormat: function() {
      let _this = this;
      return formatSeting(_this.type, _this.format, true);
    },
    getPlaceholder: function() {
      let _this = this;
      let placeholder = '';
      if (_this.placeholder) {
        placeholder = _this.placeholder;
      } else if (_this.type == 'datetime' || _this.type == 'datetimerange' || _this.type == 'date') {
        placeholder = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.date')});
      } else if (_this.type == 'year') {
        placeholder = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.particularyear')});
      } else if (_this.type == 'month') {
        placeholder = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.particularmonth')});
      } else if (_this.type == 'time') {
        placeholder = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.time')});
      } else if (_this.type == 'timerange') {
        placeholder = this.$t('form.placeholder.pleaseselect', {target: this.$t('page.timerange')});
      }
      return placeholder;
    },
    getClearable: function() {
      let _this = this;
      let clearable = _this.clearable;
      _this.validateList &&
        _this.validateList.forEach(item => {
          typeof item == 'string' && item == 'required' && !_this.multiple && (clearable = false);
          typeof item == 'object' && item.name == 'required' && !_this.multiple && (clearable = false);
        });
      return clearable;
    },
    getClass() {
      let classNameList = [];
      // if (typeof _this.width == 'string' && ['small', 'large', 'middle'].indexOf(_this.width) >= 0) {
      //   classNameList.push("input-" + small);
      // }
      if (!this.isValidPass) {
        classNameList.push('tsForm-formItem-error');
      }
      return classNameList;
    },
    getDateOptions() {
      return () => {
        let options = this.options || {};
        if (this.selectableRange && typeof this.selectableRange == 'function') {
          let dateTimeList = this.selectableRange();
          options.disabledDate = function(date) {
            return date && (dateTimeList[0] && date.valueOf() < dateTimeList[0] - 86400000) || (dateTimeList[1] && date.valueOf() > dateTimeList[1]);
          };
        }
        return options;
      };
    },
    getTimeDisabledList() { //时间限制
      return (value) => {
        let timePickerOptions = {};
        let disabledHoursList = [];
        let disabledMinutesList = [];
        if (this.type == 'datetime' && this.selectableRange && typeof this.selectableRange == 'function') {
          let dateTimeList = this.selectableRange(); 
          let startTime = dateTimeList[0] > 0 ? new Date(dateTimeList[0]) : 0;
          let endTime = dateTimeList[1] > 0 ? new Date(dateTimeList[1]) : 0;
          let startHours = 0;
          let startMinutes = 0;
          let endHours = 0;
          let endMinutes = 0;
          if (startTime > 0) {
            startHours = startTime.getHours();
            startMinutes = startTime.getMinutes();
            if ((!value && this.$utils.getDateByFormat(startTime, 'yyyy-MM-dd') == this.$utils.getCurrenttime('yyyy-MM-dd')) || (value && this.$utils.getDateByFormat(value, 'yyyy-MM-dd') == this.$utils.getDateByFormat(startTime, 'yyyy-MM-dd'))) { //开始时间
              let selectTime = -1;
              if (value) {
                selectTime = new Date(value).getHours();
              }
              for (let i = 0; i < startHours; i++) {
                disabledHoursList.push(i);
              }
              if (selectTime <= startHours) {
                for (let i = 0; i <= startMinutes; i++) {
                  disabledMinutesList.push(i);
                }
              }
            }
          }
          if (endTime > 0) {
            endHours = endTime.getHours();
            endMinutes = endTime.getMinutes();
            if ((!value && this.$utils.getDateByFormat(endTime, 'yyyy-MM-dd') == this.$utils.getCurrenttime('yyyy-MM-dd')) || (value && this.$utils.getDateByFormat(value, 'yyyy-MM-dd') == this.$utils.getDateByFormat(endTime, 'yyyy-MM-dd'))) { //结束时间
              for (let i = 0; i > endHours && i < 24; i++) {
                !disabledHoursList.find(item => item == i) && disabledHoursList.push(i);
              }
              for (let i = 0; i > endMinutes && i < 60; i++) {
                !disabledMinutesList.find(item => item == i) && disabledMinutesList.push(i);
              }
            }
          }
          timePickerOptions.disabledHours = disabledHoursList;
          timePickerOptions.disabledMinutes = disabledMinutesList;
        }
        return timePickerOptions;
      };
    }
  },
  watch: {
    value(newValue, oldValue) {
      if (newValue instanceof Array) {
        if (JSON.stringify(newValue) != JSON.stringify(this.getFormatValue())) {
          let value = this.getCurrentValue();
          this.currentValue = value.value;
          this.currentMultiple = value.multiple;
          this.validMesage = '';
          this.isValidPass = true;
          this.$emit('change-label', this.currentValue);
        }
      } else if (newValue != this.getFormatValue()) {
        // 外部回填完整值时恢复时间状态；自身日期单独值回传时不误认为已选时间。
        if (this.isExplicitTimeRequired) {
          this.explicitTimeSelected = this.hasExplicitTime(newValue);
        }
        let value = this.getCurrentValue();
        this.currentValue = value.value;
        this.currentMultiple = value.multiple;
        this.validMesage = '';
        this.isValidPass = true;
        this.$emit('change-label', this.currentValue); // 修复combineSearcher 组件默认值回显异常问题
      }
    },
    format(newValue, oldValue) {
      // 切换三种样式时同步表单值，并保留是否已选择时间的状态。
      if (this.isExplicitTimeRequired) {
        this.onChangeValue();
        return;
      }
      this.$emit('change', this.getFormatValue());
    },
    isExplicitTimeRequired() {
      // 切换显示格式时重新按外部值初始化，不能把纯日期升级为已选时间。
      this.explicitTimeSelected = this.hasExplicitTime(this.value);
      this.currentValue = this.getCurrentValue().value;
      this.validMesage = '';
      this.isValidPass = true;
    },
    readonly(newValue, oldValue) { //在只读模式切换的时候，因为iview的值可能为日期格式，导致只读模式的数据显示不正确，因此在切换模式的时候需要跟新一下currentValue的值
      if (newValue != oldValue) {
        let value = this.getCurrentValue();
        this.currentValue = value.value;
      }
    }
  }
};

function formatSeting(type, format, isFilterSymbol = false) {
  let tempFormat = format ? JSON.parse(JSON.stringify(format)) : '';
  let resultJson = 'yyyy-MM-dd HH:mm:ss';
  if (tempFormat) {
    resultJson = isFilterSymbol ? tempFormat.replace(/\|/g, '') : tempFormat;
  } else if (type == 'year') {
    resultJson = 'yyyy';
  } else if (type == 'month') {
    resultJson = 'MM';
  } else if (type == 'time' || type == 'timerange') {
    resultJson = 'HH:mm:ss';
  } else if (type == 'date') {
    resultJson = 'yyyy-MM-dd';
  }
  return resultJson;
}
</script>
<style lang="less" scoped>
</style>
