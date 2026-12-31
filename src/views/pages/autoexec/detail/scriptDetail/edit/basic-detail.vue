
<template>
  <div
    v-if="config"
    class="basic-detail"
    :class="{'without-execrtool-authority': !showExecrtoolAuthority}"
  >
    <div class="information-box">
      <div class="information bg-op padding radius-lg">
        <div class="information-title h4">
          {{ $t('page.basicinfo') }}
          <span v-if="hasAuth" class="tsfont-edit text-action" @click="edit"></span>
        </div>
        <div class="form-list">
          <div v-for="(item,index) in settingList" :key="index" class="readonly-list">
            <div class="readonly-label text-tip" :class="{'require-label':item.isRequire}">{{ item.label }}</div>
            <div class="readonly-text overflow" :title="item.text">{{ item.text }}</div>
          </div>
        </div>
      </div>
    </div>
    <component
      :is="autoexecScriptExecrtoolAuthorityComponent"
      v-if="autoexecScriptExecrtoolAuthorityComponent && showExecrtoolAuthority"
      :config="config"
    ></component>
    <div v-if="config.referenceCount > 0" class="action-list bg-op padding radius-lg">
      <div class="action-title h4">{{ $t('term.autoexec.relatecombinationtool') }}</div>
      <ReferenceList
        :id="config.id"
        :calleeType="config.type"
      ></ReferenceList>
    </div>
    <BasicEditDialog
      v-if="isEdit"
      :id="id"
      :config="settingConfig"
      :settingList="settingList"
      :operationType="operationType"
      @close="closeBasic"
    ></BasicEditDialog>
  </div>
</template>
<script>
import { actionTypeLabel } from '../common/tool-action-type.js';
import ImportComponent from '@/views/components/import-component.js';

export default {
  name: '',
  components: {
    BasicEditDialog: () => import('./basic-edit-dialog'),
    ReferenceList: () => import('@/resources/components/ReferenceSelect/ReferenceList.vue')
  },
  filters: {
  },
  props: {
    config: {type: Object, default: () => {}},
    operationType: { //工具类型
      type: String,
      default: 'script'
    },
    showExecrtoolAuthority: {
      type: Boolean,
      default: true
    }
  },
  data() {
    return {
      id: null,
      isEdit: false,
      settingConfig: {
        name: '',
        typeId: '',
        catalogId: null, // 工具目录
        execMode: '',
        riskId: '',
        actionType: 'autoexec',
        isLib: 0,
        defaultProfileId: null,
        customTemplateId: null,
        description: ''
      },
      settingList: [
        {
          name: 'name',
          text: '',
          label: this.$t('page.name'),
          isRequired: true
        },
        {
          name: 'typeName',
          text: '',
          label: this.$t('term.autoexec.toolclassification'),
          isRequired: true
        },
        {
          name: 'catalogName',
          text: '-',
          label: this.$t('term.autoexec.directorytool'),
          isRequired: true
        },
        {
          name: 'isLibName',
          text: '-',
          label: this.$t('term.autoexec.islibraryfile'),
          isRequired: true
        }
      ],
      isNotLibSettingList: [
        {
          name: 'execModeText',
          text: '',
          label: this.$t('page.executionmode'),
          isRequired: true
        },
        {
          name: 'riskName',
          text: '',
          label: this.$t('term.autoexec.risklevel'),
          isRequired: true
        },
        {
          name: 'actionType',
          text: '',
          label: this.$t('term.autoexec.actiontype'),
          isRequired: true
        },
        {
          name: 'customTemplateName',
          text: '-',
          label: this.$t('page.customtemplate'),
          isRequired: false
        },
        {
          name: 'defaultProfileName',
          text: '-',
          label: this.$t('term.autoexec.presetparameterset'),
          isRequired: false
        },
        {
          name: 'description',
          text: '-',
          label: this.$t('page.description'),
          isRequired: false
        }],
      isLibSettingList: [
        {
          name: 'defaultProfileName',
          text: '-',
          label: this.$t('term.autoexec.presetparameterset'),
          isRequired: false
        },
        {
          name: 'description',
          text: '-',
          label: this.$t('page.description'),
          isRequired: false
        }]
    };
  },
  beforeCreate() {},
  created() {},
  beforeMount() {},
  mounted() {},
  beforeUpdate() {},
  updated() {},
  activated() {},
  deactivated() {},
  beforeDestroy() {},
  destroyed() {},
  methods: {
    initData() {
      if (this.config) {
        // 库文件不单独执行，因此不展示执行方式、风险等级和操作类型。
        let testIndex = this.settingList.findIndex(item => item.name == 'defaultProfileName');
        if (testIndex == -1) {
          if (this.config.isLib == 1) {
            this.settingList = this.settingList.concat(this.isLibSettingList);
          } else {
            this.settingList = this.settingList.concat(this.isNotLibSettingList);
          }
        }
        this.id = this.config.id;
        Object.keys(this.config).forEach(key => {
          let i = this.config[key];
          if (this.settingConfig.hasOwnProperty(key)) {
            this.settingConfig[key] = i;
            if (key == 'catalogId') {
              // 处理工具目录回显问题
              this.settingConfig[key] = this.$toolCatalogUtils.handleCatalogIdAlltoZero(this.settingConfig);
            }
          }
        });
        // 详情接口与工具库共用 toolActionType，表单沿用保存接口的 actionType。
        this.settingConfig.actionType = this.config.toolActionType || 'autoexec';
        this.settingList.forEach(item => {
          if (item.name === 'actionType') {
            item.text = actionTypeLabel(this, this.settingConfig.actionType);
          } else if (this.config[item.name]) {
            item.text = this.config[item.name] || '-';
          }
        });
      }
    },
    edit() {
      this.isEdit = true;
    },
    save() {
      this.$emit('updetaScriptName', data.name);
      this.isEdit = false;
    },
    togoAction(item) {
      window.open(HOME + '/autoexec.html#/action-detail?id=' + item.id + '&versionStatus=passed', '_blank');
    },
    // 只有基本信息保存成功才更新详情文本和下一次编辑使用的分类。
    closeBasic(list, settingConfig) {
      if (list && list.length) {
        this.settingList = list;
        const findItem = list.find(item => item.name === 'name');
        if (findItem) {
          this.$emit('updetaScriptName', findItem.text);
        }
        this.settingConfig = settingConfig;
        this.$emit('updateIsLib', this.settingConfig.isLib);
      }
      this.isEdit = false;
    }
  },
  computed: {
    hasAuth() { //脚本基本信息的保存权限
      return this.$store.getters.userAuthList.includes('AUTOEXEC_SCRIPT_MODIFY');
    },
    autoexecScriptExecrtoolAuthorityComponent() {
      // 商业模块不存在时 ImportComponent 中不会有该组件，基础页面保持静默不显示。
      return ImportComponent && ImportComponent.autoexecScriptExecrtoolAuthority ? ImportComponent.autoexecScriptExecrtoolAuthority : null;
    }
  },
  watch: {
    config: {
      handler(val) {
        this.initData();
      },
      deep: true,
      immediate: true
    }
  }
};
</script>
<style lang="less" scoped>
.basic-detail{
  // 直接执行入口收起到顶部后，基本信息随内容自然撑开，避免卡片内部出现独立滚动条。
  &.without-execrtool-authority {
    .information {
      height: auto;
      overflow-y: visible;
    }
    .action-list {
      height: auto;
      overflow-y: visible;
    }
  }
  .information-box{
    padding-bottom: @space-normal;
  }
  .information{
    height: 520px;
    overflow-y: auto;
    .readonly-list {
      &:not(:last-child){
        margin-bottom: 16px;
      }
    }
    .readonly-text{
      width: 100%;
      padding-top: 6px;
    }
  }
  .information-title,
  .action-title {
    padding-bottom: 12px;
  }
  .action-list{
    min-height: 100px;
    height: calc(100vh - @top-height - @actionbar-height - @space-normal - @space-normal - 2px - 520px);
    overflow-y: auto;
  }
  .action-name{
    width: 100%;
    padding-bottom: 16px;
  }
  .action-icon{
    position: absolute;
    top: -30px;
    right: 0;
  }
}
</style>
