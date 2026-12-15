<template>
  <div>
    <TsFormItem
      v-for="field in visibleFields"
      :key="field.name"
      :label="field.labelKey ? $t(field.labelKey) : field.label"
      :required="!!field.required"
      labelPosition="top"
    >
      <component
        :is="controls[field.type]"
        ref="inputs"
        v-bind="fieldProps(field)"
        :value="value[field.name]"
        @change="updateField(field.name, $event)"
      >
        <template v-if="field.optionFields" v-slot:option="{ item }">
          <span>{{ item[field.optionFields[0]] }}</span>
          <span class="text-grey ml-xs">{{ field.optionFields.slice(1).map(key => item[key]).filter(Boolean).join(' · ') }}</span>
        </template>
      </component>
      <div v-if="field.tipKey" class="text-tip mt-xs">{{ $t(field.tipKey) }}</div>
      <div v-if="missingLiteral(field)" class="text-error">{{ $t(field.errorKey) }}</div>
    </TsFormItem>
  </div>
</template>
<script>
import TsFormItem from '@/resources/plugins/TsForm/TsFormItem';
import TsFormInput from '@/resources/plugins/TsForm/TsFormInput';
import TsFormSelect from '@/resources/plugins/TsForm/TsFormSelect';
import TsFormRadio from '@/resources/plugins/TsForm/TsFormRadio';
import TsFormCheckbox from '@/resources/plugins/TsForm/TsFormCheckbox';
import TsFormSwitch from '@/resources/plugins/TsForm/TsFormSwitch';

export default {
  components: { TsFormItem, TsFormInput, TsFormSelect, TsFormRadio, TsFormCheckbox, TsFormSwitch },
  props: {
    fields: { type: Array, required: true },
    value: { type: Object, required: true },
    previousItems: { type: Array, default: () => [] }
  },
  data() {
    return {
      controls: {
        text: 'TsFormInput',
        textarea: 'TsFormInput',
        number: 'TsFormInput',
        select: 'TsFormSelect',
        radio: 'TsFormRadio',
        checkbox: 'TsFormCheckbox',
        switch: 'TsFormSwitch'
      }
    };
  },
  methods: {
    /** 上游来源唯一时才带入筛选值，避免从多个步骤中猜测来源。 */
    optionParams(field) {
      const params = { ...field.params };
      Object.entries(field.paramFields || {}).forEach(([key, name]) => {
        params[key] = this.value[name];
      });
      Object.entries(field.previousParams || {}).forEach(([key, source]) => {
        const items = this.previousItems.filter(item => item.isActive && item.apiToken === source.apiToken);
        if (items.length === 1 && items[0].requestParam && items[0].requestParam[source.field] != null) {
          params[key] = items[0].requestParam[source.field];
        }
      });
      return params;
    },
    /** 仅传入内部控件支持的属性，候选可来自静态列表或租户接口。 */
    fieldProps(field) {
      const props = { validateList: field.required ? ['required'] : [] };
      if (field.placeholderKey) {
        props.placeholder = this.$t(field.placeholderKey);
      }
      if (this.controls[field.type] === 'TsFormInput') {
        props.type = field.type;
      }
      ['rows', 'min', 'max', 'maxlength', 'trueValue', 'falseValue', 'multiple', 'valueName', 'textName', 'rootName', 'dataList'].forEach(key => {
        if (field[key] != null) {
          props[key] = field[key];
        }
      });
      if (field.type === 'select') {
        Object.assign(props, { transfer: true, firstSelect: false, search: true, filterName: field.optionFields });
      }
      if (field.url || field.dynamicUrl) {
        props.params = this.optionParams(field);
        if (field.url) {
          props.url = field.url;
        } else {
          props.dynamicUrl = field.dynamicUrl;
        }
        if (field.filter) {
          props.dealDataByUrl = list => (list || []).filter(row => Object.entries(field.filter).every(([key, expected]) => row[key] === expected));
        }
      }
      return props;
    },
    /** 修改上游值时同时清空依赖它的选择，包括级联的下游字段。 */
    updateField(name, value) {
      if (this.$utils.isSame(this.value[name], value)) {
        return;
      }
      const next = { ...this.value, [name]: value };
      const changed = new Set([name]);
      changed.forEach(key => {
        this.fields.forEach(field => {
          if (!changed.has(field.name) && Object.values(field.paramFields || {}).includes(key)) {
            next[field.name] = field.multiple || field.type === 'checkbox' ? [] : null;
            changed.add(field.name);
          }
        });
      });
      this.$emit('input', next);
    },
    /** 检查模板是否保留配置指定的占位符。 */
    missingLiteral(field) {
      return field.contains && !String(this.value[field.name] || '').includes(field.contains);
    },
    /** 提交前触发控件自身校验和配置声明的模板校验。 */
    valid() {
      const results = (this.$refs.inputs || []).map(input => !input.valid || input.valid());
      return results.every(Boolean) && this.visibleFields.every(field => !this.missingLiteral(field) && this.controls[field.type]);
    }
  },
  computed: {
    /** 依赖的参数未选择时不请求无范围限制的候选列表，旧值仍可回显。 */
    visibleFields() {
      return this.fields.filter(field => {
        const current = this.value[field.name];
        const hasValue = Array.isArray(current) ? current.length > 0 : current != null && current !== '';
        return hasValue || Object.values(field.paramFields || {}).every(name => this.value[name] != null && this.value[name] !== '');
      });
    }
  }
};
</script>
