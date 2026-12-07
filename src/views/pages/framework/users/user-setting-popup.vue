<template>
  <TsTable
    v-if="loaded || loading"
    v-bind="tableConfig"
    :loading="loading"
    :theadList="theadList"
    :aria-busy="!!pendingKey"
  >
    <template v-slot:checked="{ row }">
      <TsFormSwitch
        :value="row.checked"
        :disabled="!!pendingKey"
        :aria-label="row.text"
        @on-change="changeChecked(row, $event)"
      />
      <span v-if="pendingKey === getRowKey(row)" class="text-grey" role="status">{{ $t('page.saving') }}</span>
    </template>
    <template v-slot:userProfileOperateList="{ row }">
      <span v-if="row.checked" class="text-grey">{{ $t('term.framework.personalization.chooseinpopup') }}</span>
      <TsFormSelect
        v-else
        :value="row.userProfileOperateList.find(item => item.checked)?.value"
        :dataList="row.userProfileOperateList"
        :clearable="false"
        :disabled="!!pendingKey"
        :isChangeWrite="false"
        :aria-label="$t('term.framework.defaultitem')"
        transfer
        @on-change="changeOperation(row, $event)"
      />
    </template>
  </TsTable>
  <Button v-else @click="getProfileList">{{ $t('page.retry') }}</Button>
</template>

<script>
export default {
  name: 'UserSettingPopup',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsFormSelect: () => import('@/resources/plugins/TsForm/TsFormSelect.vue'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch.vue')
  },
  data() {
    return {
      loading: false,
      loaded: false,
      pendingKey: '',
      tableConfig: { tbodyList: [] }
    };
  },
  created() {
    this.getProfileList();
  },
  methods: {
    // 按模块与触发场景定位行，保存期间锁住同一份服务端配置。
    getRowKey(row) {
      return JSON.stringify([row.moduleId, row.value]);
    },
    // 将服务端按模块返回的配置展开成场景行。
    async getProfileList() {
      this.loading = true;
      try {
        const res = await this.$api.framework.user.getProfile({});
        if (res?.Status === 'OK') {
          this.tableConfig.tbodyList = (res.Return || []).flatMap(module =>
            (module.config ? JSON.parse(module.config) : []).map(row => ({
              ...row,
              checked: Number(row.checked),
              moduleId: module.moduleId,
              moduleName: module.moduleName
            }))
          );
          this.loaded = true;
        }
      } catch (error) {
        // 请求层负责接口异常提示，解析失败会显示读取失败。
        if (error instanceof SyntaxError) {
          this.$Message.error(this.$t('message.apiexception'));
        }
      } finally {
        this.loading = false;
      }
    },
    // 关闭弹窗时沿用原有的最后一项默认操作。
    changeChecked(row, checked) {
      const lastOption = row.userProfileOperateList[row.userProfileOperateList.length - 1];
      return this.saveProfile(row, checked, checked ? '' : lastOption?.value);
    },
    // 只有用户实际选择其他操作才发送请求。
    changeOperation(row, value) {
      if (value && !row.userProfileOperateList.some(item => item.checked && item.value === value)) {
        return this.saveProfile(row, 0, value);
      }
    },
    // 乐观更新控件，写入失败时恢复最后保存的状态。
    async saveProfile(row, checked, operate) {
      if (this.pendingKey || (!checked && !operate)) {
        return;
      }
      const previousChecked = row.checked;
      const previousOptions = row.userProfileOperateList.map(item => item.checked);
      this.pendingKey = this.getRowKey(row);
      row.checked = checked;
      row.userProfileOperateList.forEach(item => {
        item.checked = Number(!checked && item.value === operate);
      });
      let saved = false;
      try {
        const res = await this.$api.framework.user.saveProfile({ moduleId: row.moduleId, checked, name: row.value, operate });
        saved = res?.Status === 'OK';
        if (saved) {
          this.$Message.success(this.$t('message.updatesuccess'));
        } else {
          this.$Message.error(this.$t('message.savefailed'));
        }
      } catch (error) {
        // 请求层已提示异常，下面统一恢复原状态。
      } finally {
        if (!saved) {
          row.checked = previousChecked;
          row.userProfileOperateList.forEach((item, index) => {
            item.checked = previousOptions[index];
          });
        }
        this.pendingKey = '';
      }
    }
  },
  computed: {
    // 从语言包提供表头，跟随当前界面语言。
    theadList() {
      return [
        { title: this.$t('page.module'), key: 'moduleName' },
        { title: this.$t('term.framework.personalization.triggerscenario'), key: 'text' },
        { title: this.$t('term.framework.personalization.showpopup'), key: 'checked', width: 132 },
        { title: this.$t('term.framework.personalization.actionwithoutpopup'), key: 'userProfileOperateList' }
      ];
    }
  }
};
</script>
