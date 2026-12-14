<template>
  <div>
    <TsFormSelect v-model="value" :dataList="dataList"></TsFormSelect>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect')
  },
  props: { item: Object, type: String },
  data() {
    return {
      dataList: [
        {
          text: 'yes',
          value: 'yes'
        },
        {
          text: 'no',
          value: 'no'
        }
      ],
      value: 'yes'
    };
  }
};
</script>
