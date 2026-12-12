<template>
  <div>
    <TsFormItem :label="label" labelPosition="top">
      <TsFormRadio
        :value="action"
        :dataList="actionList"
        :disabled="!targetApp"
        @change="changeAction"
      ></TsFormRadio>
      <div class="text-grey mt-xs">
        <div>{{ $t('term.rdm.useoriginaldesc') }}</div>
        <div>{{ $t('term.rdm.createcopydesc') }}</div>
      </div>
      <div v-if="!targetApp" class="text-grey mt-xs">
        {{ $t(isTemplate ? 'term.rdm.templatetargetappdisabled' : 'term.rdm.targetappdisabled') }}
      </div>
    </TsFormItem>
    <div v-if="!isTemplate" class="mt-md">
      <Button type="primary" :disabled="!targetApp" @click="save">{{ $t('page.save') }}</Button>
    </div>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    TsFormRadio: () => import('@/resources/plugins/TsForm/TsFormRadio')
  },
  inject: {
    getProjectApp: { default: null }
  },
  props: {
    appData: { type: Object, required: true },
    templateAppList: { type: Array },
    toAppType: { type: String, required: true },
    relType: { type: String, required: true },
    label: { type: String, required: true }
  },
  data() {
    return {
      pendingAction: null,
      actionList: [
        { value: 'original', text: this.$t('term.rdm.useoriginal') },
        { value: 'copy', text: this.$t('term.rdm.createcopy') }
      ]
    };
  },
  methods: {
    // 仅在当前项目内按旧应用 ID 匹配，模板始终使用应用类型。
    matches(item) {
      if (item?.relType?.toLowerCase() !== this.relType) return false;
      if (item.toAppType?.toLowerCase() === this.toAppType) return true;
      if (this.isTemplate || item.toAppId == null) return false;
      const target = this.targetApp || this.getProjectApp?.(this.toAppType, false);
      return target && String(item.toAppId) === String(target.id);
    },
    // 模板显式记录原件或副本，项目沿用省略默认原件策略的保存方式。
    updatedStrategies(action) {
      const list = this.relStrategyList.filter(item => !this.matches(item));
      if (this.isTemplate || action === 'copy') {
        list.push({ toAppType: this.toAppType, relType: this.relType, action });
      }
      return list;
    },
    // 模板只改动草稿中的关联策略，其他配置由各自页签维护。
    changeAction(action) {
      if (!this.targetApp) return;
      if (this.isTemplate) {
        this.$set(this.appData.config, 'relStrategyList', this.updatedStrategies(action));
      } else {
        this.pendingAction = action;
      }
    },
    // 项目仍通过应用配置接口独立保存，失败时保留当前选择。
    save() {
      if (this.isTemplate || !this.targetApp) return;
      const action = this.action;
      const config = this.$utils.deepClone(this.appData.config || {});
      config.relStrategyList = this.updatedStrategies(action);
      return this.$api.rdm.app.saveAppConfig({ id: this.appData.id, config }).then(res => {
        if (res.Status === 'OK') {
          this.$set(this.appData, 'config', config);
          if (this.pendingAction === action) this.pendingAction = null;
          this.$Message.success(this.$t('message.savesuccess'));
        }
      });
    }
  },
  computed: {
    // 模板传入当前草稿的应用列表，即使为空也不能读取项目配置。
    isTemplate() {
      return Array.isArray(this.templateAppList);
    },
    // 是否允许编辑只取决于目标应用当前是否启用。
    targetApp() {
      if (this.isTemplate) return this.templateAppList.find(item => item.appType === this.toAppType);
      return this.getProjectApp?.(this.toAppType, true);
    },
    relStrategyList() {
      return this.appData.config?.relStrategyList || [];
    },
    // 停用目标应用时仍回显已保存的选择；旧项目缺少策略时默认使用原件。
    action() {
      if (this.pendingAction) return this.pendingAction;
      const strategy = this.relStrategyList.find(this.matches);
      return strategy?.action === 'copy' ? 'copy' : 'original';
    }
  },
  watch: {
    // 项目尚未保存的选择不能覆盖停用期间应显示的已保存值。
    targetApp(app) {
      if (!app) this.pendingAction = null;
    }
  }
};
</script>
