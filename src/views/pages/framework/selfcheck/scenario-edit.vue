<template>
  <div>
    <TsContain>
      <template v-slot:navigation>
        <span v-if="$hasBack()" class="tsfont-left text-action" @click="$back()">{{ $getFromPage() }}</span>
      </template>
      <template v-slot:topLeft>
        <span>{{ scenarioData.id ? $t('term.framework.selfcheck.editscenario') : $t('term.framework.selfcheck.newscenario') }}</span>
      </template>
      <template v-slot:topRight>
        <div class="action-group">
          <div v-if="scenarioData.id" class="action-item">
            <TsFormSwitch
              :value="isScenarioEnabled"
              :trueValue="true"
              :falseValue="false"
              :showStatus="true"
              :trueText="$t('page.isactived')"
              :falseText="$t('page.ban')"
              :disabled="isStatusSwitchDisabled"
              :beforeChange="beforeChangeScenarioStatus"
              @change="scenarioData.status = $event ? 'ENABLED' : 'DISABLED'"
            ></TsFormSwitch>
          </div>
          <div class="action-item">
            <Button
              type="primary"
              :loading="saving"
              :disabled="statusUpdating"
              @click="saveScenario"
            >{{ $t('page.save') }}</Button>
          </div>
        </div>
      </template>
      <template v-slot:content>
        <div class="mb-md">
          <TsFormItem :label="$t('page.name')" :required="true">
            <TsFormInput
              ref="nameInput"
              v-model="scenarioData.name"
              :maxlength="100"
              :validateList="['required']"
            ></TsFormInput>
          </TsFormItem>
          <TsFormItem :label="$t('page.description')">
            <TsFormInput v-model="scenarioData.description" type="textarea" :maxlength="500"></TsFormInput>
          </TsFormItem>
        </div>
        <TsFormItem :label="$t('term.framework.selfcheck.checkitem')" :required="true">
          <div class="flex-between mb-sm">
            <div class="action-group">
              <span class="action-item tsfont-plus text-action" @click="addItem">{{ $t('term.framework.selfcheck.checkitem') }}</span>
              <span v-if="hasInvalidItem" class="action-item text-error tsfont-warning-s">{{ $t('term.framework.selfcheck.invaliditemtip') }}</span>
            </div>
            <Button v-if="scenarioData.itemList.length > 1" type="text" @click="toggleAll">
              <span :class="allExpanded ? 'tsfont-drop-down' : 'tsfont-drop-right'">{{ $t(allExpanded ? 'page.putawayall' : 'page.expandall') }}</span>
            </Button>
          </div>
          <ScenarioSteps
            v-if="scenarioData.itemList.length"
            v-model="expandedItemIds"
            :itemList="scenarioData.itemList"
            editable
            @reorder="updateRowSort"
          >
            <template v-slot:actions="{ item, index }">
              <div class="action-group ml-md">
                <Button type="text" @click="editItem(item, index)">
                  <span class="tsfont-edit">{{ $t('page.edit') }}</span>
                </Button>
                <Button type="text" @click="deleteItem(index)">
                  <span class="tsfont-trash-o">{{ $t('page.delete') }}</span>
                </Button>
              </div>
            </template>
          </ScenarioSteps>
          <div v-else class="text-grey padding-md text-center">{{ $t('page.nodata') }}</div>
        </TsFormItem>
      </template>
    </TsContain>
    <SelfCheckScenarioItemEdit
      v-if="editingItem"
      :item="editingItem.data"
      :scenarioId="scenarioData.id"
      :previousItems="scenarioData.itemList.slice(0, editingItem.index < 0 ? scenarioData.itemList.length : editingItem.index)"
      @close="closeItemEdit"
    ></SelfCheckScenarioItemEdit>
  </div>
</template>
<script>
import { brokenStepDependency, invalidConditionStep } from './selfcheck-condition.js';

export default {
  name: 'SelfCheckScenarioEdit',
  components: {
    TsContain: () => import('@/resources/components/TsContain/TsContain.vue'),
    ScenarioSteps: () => import('./scenario-steps.vue'),
    TsFormItem: () => import('@/resources/plugins/TsForm/TsFormItem'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch'),
    SelfCheckScenarioItemEdit: () => import('./scenario-item-edit.vue')
  },
  data() {
    return {
      scenarioData: {
        id: null,
        name: '',
        description: '',
        status: 'ENABLED',
        version: null,
        itemList: []
      },
      editingItem: null,
      saving: false,
      statusUpdating: false,
      expandedItemIds: []
    };
  },
  created() {
    if (this.$route.query.id) {
      this.getScenario(this.$route.query.id);
    }
  },
  methods: {
    getScenario(id) {
      return this.$api.framework.selfcheck.getScenario({ id }).then(res => {
        if (res.Status === 'OK') {
          const data = res.Return || {};
          data.itemList = data.itemList || [];
          // 保存后新增项获得正式 ID，按提交顺序恢复展开位置。
          const expanded = this.scenarioData.itemList.map(item => this.expandedItemIds.includes(item.id || item.draftId));
          if (expanded.length) {
            this.expandedItemIds = data.itemList.filter((item, index) => expanded[index]).map(item => item.id);
          } else {
            const first = data.itemList.find(item => item.isActive) || data.itemList[0];
            this.expandedItemIds = first ? [first.id] : [];
          }
          this.scenarioData = data;
          this.resetSort();
        }
      });
    },
    addItem() {
      this.editingItem = { index: -1, data: null };
    },
    editItem(row, index) {
      this.editingItem = { index, data: row };
    },
    closeItemEdit(item) {
      if (item) {
        if (this.editingItem.index > -1) {
          this.$set(this.scenarioData.itemList, this.editingItem.index, item);
        } else {
          item.draftId = this.$utils.setUuid();
          this.scenarioData.itemList.push(item);
          this.expandedItemIds.push(item.draftId);
        }
        this.resetSort();
      }
      this.editingItem = null;
    },
    deleteItem(index) {
      this.$createDialog({
        title: this.$t('dialog.title.deleteconfirm'),
        content: this.$t('dialog.content.deleteconfirm', { target: this.getTargetName(this.scenarioData.itemList[index]) }),
        btnType: 'error',
        'on-ok': vnode => {
          const [removed] = this.scenarioData.itemList.splice(index, 1);
          this.expandedItemIds = this.expandedItemIds.filter(id => id !== (removed.id || removed.draftId));
          this.resetSort();
          vnode.isShow = false;
        }
      });
    },
    /** 只修改展开状态，预览不改变检查项配置。 */
    toggleAll() {
      this.expandedItemIds = this.allExpanded ? [] : this.scenarioData.itemList.map(item => item.id || item.draftId);
    },
    /** 仅接收保留上游依赖的排序，拒绝时拖拽组件沿用原列表。 */
    updateRowSort(list) {
      const conflict = brokenStepDependency(this.scenarioData.itemList, list);
      if (conflict) {
        this.$Message.warning(this.$t('term.framework.selfcheck.sortdependency', {
          target: this.getTargetName(conflict.item),
          variable: conflict.name
        }));
        return;
      }
      this.scenarioData.itemList = list;
      this.resetSort();
    },
    resetSort() {
      this.scenarioData.itemList.forEach((item, index) => {
        this.$set(item, 'sort', index + 1);
      });
    },
    getTargetName(row) {
      return row.apiName || row.apiToken;
    },
    buildSaveData() {
      const data = {
        id: this.scenarioData.id,
        name: this.scenarioData.name,
        description: this.scenarioData.description,
        status: this.scenarioData.status,
        version: this.scenarioData.version,
        itemList: this.scenarioData.itemList.map(item => ({
          id: item.id,
          isActive: item.isActive,
          sort: item.sort,
          apiToken: item.apiToken,
          requestParam: item.requestParam,
          executionConfig: item.executionConfig,
          verifyScript: item.verifyScript,
          apiTimeout: item.apiTimeout,
          scriptTimeout: item.scriptTimeout
        }))
      };
      if (this.hasInvalidItem && data.status === 'ENABLED') {
        data.status = 'DRAFT';
      }
      return data;
    },
    async saveScenario(showMessage = true) {
      if (!this.$refs.nameInput || !this.$refs.nameInput.valid()) {
        return false;
      }
      if (!this.scenarioData.itemList.length) {
        this.$Message.warning(this.$t('term.framework.selfcheck.itemrequired'));
        return false;
      }
      if (this.isScenarioEnabled && !this.activeItemList.length) {
        this.$Message.warning(this.$t('term.framework.selfcheck.enableblocked'));
        return false;
      }
      const step = invalidConditionStep(this.scenarioData.itemList);
      if (step) {
        this.$Message.warning(this.$t('term.framework.selfcheck.invalidstepcondition', { step }));
        return false;
      }
      this.saving = true;
      try {
        const res = await this.$api.framework.selfcheck.saveScenario(this.buildSaveData());
        if (res.Status === 'OK') {
          const result = res.Return || {};
          this.scenarioData.id = result.id || this.scenarioData.id;
          this.scenarioData.version = result.version || this.scenarioData.version;
          if (Array.isArray(result.diagnosticList) && result.diagnosticList.length) {
            this.applySaveDiagnostic(result.diagnosticList);
          }
          if (result.isScriptValid === false || result.isScriptValid === 0) {
            this.scenarioData.status = 'DRAFT';
          }
          if (this.scenarioData.id) {
            await this.getScenario(this.scenarioData.id);
          }
          if (showMessage) {
            this.$Message.success(this.$t('message.savesuccess'));
          }
          if (!this.$route.query.id && this.scenarioData.id) {
            this.$router.replace({ name: 'scenario-edit', query: { id: this.scenarioData.id } });
          }
          return true;
        }
      } finally {
        this.saving = false;
      }
      return false;
    },
    applySaveDiagnostic(diagnosticList) {
      diagnosticList.forEach(diagnostic => {
        const item = this.scenarioData.itemList.find(row => String(row.id) === String(diagnostic.itemId));
        if (item) {
          this.$set(item, 'isScriptValid', false);
          this.$set(item, 'diagnosticList', diagnostic.diagnosticList || [diagnostic]);
        }
      });
    },
    /** 接口成功后由开关的 change 事件同步状态，避免提前更新绑定值导致二次翻转。 */
    async beforeChangeScenarioStatus() {
      if (this.statusUpdating) {
        return false;
      }
      const targetStatus = this.isScenarioEnabled ? 'DISABLED' : 'ENABLED';
      if (targetStatus === 'ENABLED' && !this.canEnable) {
        return false;
      }
      this.statusUpdating = true;
      try {
        if (targetStatus === 'ENABLED') {
          const saved = await this.saveScenario(false);
          if (!saved || !this.canEnable) {
            return false;
          }
        }
        const res = await this.$api.framework.selfcheck.updateScenarioStatus({
          id: this.scenarioData.id,
          status: targetStatus,
          version: this.scenarioData.version
        });
        if (res.Status === 'OK') {
          if (res.Return && res.Return.version) {
            this.scenarioData.version = res.Return.version;
          }
          this.$Message.success(this.$t('message.updatesuccess'));
          return true;
        }
      } catch {
        return false;
      } finally {
        this.statusUpdating = false;
      }
      return false;
    }
  },
  computed: {
    /** 已删除检查项不参与展开状态判断。 */
    allExpanded() {
      return this.scenarioData.itemList.length > 0 && this.scenarioData.itemList.every(item => this.expandedItemIds.includes(item.id || item.draftId));
    },
    activeItemList() {
      return this.scenarioData.itemList.filter(item => item.isActive === 1 || item.isActive === true);
    },
    hasInvalidItem() {
      return this.activeItemList.some(item => item.isScriptValid !== true && item.isScriptValid !== 1);
    },
    canEnable() {
      return !!this.scenarioData.id && this.activeItemList.length > 0 && !this.hasInvalidItem;
    },
    isScenarioEnabled() {
      return this.scenarioData.status === 'ENABLED';
    },
    isStatusSwitchDisabled() {
      return this.saving || this.statusUpdating || (!this.isScenarioEnabled && !this.canEnable);
    }
  }
};
</script>
