<template>
  <div>
    <TsForm
      v-model="formValue"
      :item-list="formConfig"
    >
    </TsForm>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsForm: () => import('@/resources/plugins/TsForm/TsForm')
  },
  props: {item: Object, type: String},
  data() {
    return {
      formValue: {
        checkboxName: ['name'],
        radioName: 'name'
      },
      formConfig: {
        checkboxName: {
          type: 'checkbox',
          label: this.$t('page.multipleselection') + '(' + this.$t('page.disable') + ')',
          labelWidth: 160,
          disabled: true,
          dataList: [
            {
              text: 'name',
              value: 'name'
            }
          ]
        },
        radioName: {
          type: 'radio',
          label: this.$t('page.singleoption') + '(' + this.$t('page.disable') + ')',
          labelWidth: 160,
          disabled: true,
          dataList: [
            {
              text: 'name',
              value: 'name'
            }
          ]
        }
      }
    };
  }
};
</script>
