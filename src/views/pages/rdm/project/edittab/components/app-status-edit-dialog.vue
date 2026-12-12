<template>
  <TsDialog v-bind="dialogConfig" @on-close="close">
    <template v-slot>
      <TsForm
        v-if="!loading"
        ref="form"
        v-model="statusData"
        :item-list="formConfig"
      >
        <template v-slot:color>
          <ColorPicker
            v-model="statusData.color"
            :transfer="true"
            recommend
            class="colorPicker"
            transfer-class-name="color-picker-transfer-class"
          />
        </template>
        <template v-slot:scope>
          <TsFormRadio
            v-model="statusData.scope"
            :dataList="scopeList"
          ></TsFormRadio>
        </template>
      </TsForm>
    </template>
    <template v-slot:footer>
      <Button @click="close()">{{ $t('page.cancel') }}</Button>
      <Button type="primary" :loading="loading" @click="save()">{{ $t('page.confirm') }}</Button>
    </template>
  </TsDialog>
</template>
<script>
export default {
  name: '',
  components: {
    TsForm: () => import('@/resources/plugins/TsForm/TsForm'),
    TsFormRadio: () => import('@/resources/plugins/TsForm/TsFormRadio')
  },
  props: {
    status: { type: Object },
    appId: { type: Number },
    validateStatus: { type: Function, required: true }
  },
  data() {
    return {
      // 即使模板由项目另存并带有旧 ID，也只在项目模式加载状态详情。
      loading: !!(this.appId && this.status),
      statusData: { appId: this.appId, ...this.$utils.deepClone(this.status || {}), scope: this.status?.scope || 'all' },
      scopeList: [
        { value: 'original', text: this.$t('term.rdm.original') },
        { value: 'copy', text: this.$t('term.rdm.copy') },
        { value: 'all', text: this.$t('term.rdm.allavailable') }
      ],
      dialogConfig: {
        title: this.status ? this.$t('dialog.title.edittarget', {'target': this.$t('page.status')}) : this.$t('dialog.title.addtarget', {'target': this.$t('page.status')}),
        isShow: true,
        width: 'small',
        type: 'modal',
        maskClose: false
      },
      formConfig: {
        id: {
          type: 'text',
          isHidden: true
        },
        name: {
          type: 'text',
          label: this.$t('page.uniquekey'),
          maxlength: 50,
          disabled: !!this.status,
          validateList: ['required', 'char']
        },
        label: {
          type: 'text',
          label: this.$t('page.name'),
          maxlength: 50,
          validateList: ['required']
        },
        color: {
          type: 'slot',
          label: this.$t('page.color')
        },
        scope: {
          type: 'slot',
          label: this.$t('term.rdm.scope')
        },
        description: {
          type: 'textarea',
          maxlength: 500,
          label: this.$t('page.description')
        }
      }
    };
  },
  // 项目状态列表不包含完整说明，编辑时读取详情。
  async created() {
    if (this.loading) {
      const res = await this.$api.rdm.status.getStatusById(this.status.id);
      if (!res.Return) {
        this.close();
        return;
      }
      this.statusData = { ...res.Return, scope: res.Return.scope || 'all' };
      this.loading = false;
    }
  },
  methods: {
    // 关闭时由父组件决定是否刷新项目数据。
    close(needRefresh) {
      this.$emit('close', needRefresh);
    },
    // 模板仅提交给父级草稿，项目继续即时保存。
    async save() {
      if (this.loading || !this.$refs.form.valid() || !this.validateStatus(this.statusData)) {
        return;
      }
      if (!this.appId) {
        this.$emit('save', this.statusData);
        this.close();
        return;
      }
      this.loading = true;
      try {
        const res = await this.$api.rdm.status.saveStatus(this.statusData);
        if (res.Status === 'OK') {
          this.$Message.success(this.$t('message.savesuccess'));
          this.close(true);
        }
      } finally {
        this.loading = false;
      }
    }
  }
};
</script>
