<template>
  <div>
    <div class="mb-md">
      <a class="tsfont-plus" href="javascript:void(0)" @click="editStatus()">{{ $t('page.status') }}</a>
    </div>
    <div class="tstable-container tstable-normal border tstable-no-fixedHeader radius-lg">
      <div class="tstable-main bg-op table-radius-main">
        <TsTable :theadList="theadList" :tbodyList="finalStatusList" canExpand>
          <template v-slot:fromstatus="{ row }">
            <div>
              <span :style="{ color: row.color }">
                <strong>{{ row.label }}</strong>
              </span>
              <span class="text-grey">[{{ row.name }}]</span>
            </div>
          </template>
          <template v-slot:isStart="{ row }">
            <TsFormSwitch
              v-if="row[statusKey]"
              :value="row.isStart"
              :trueValue="1"
              :falseValue="0"
              @on-change="changeStatusType(row, 'start', $event)"
            ></TsFormSwitch>
          </template>
          <template v-slot:isEnd="{ row }">
            <TsFormSwitch
              v-if="row[statusKey]"
              :value="row.isEnd"
              :trueValue="1"
              :falseValue="0"
              @on-change="changeStatusType(row, 'end', $event)"
            ></TsFormSwitch>
          </template>
          <template v-slot:scope="{ row }">
            <span v-if="row[statusKey]">{{ getScopeText(row.scope) }}</span>
          </template>
          <template v-slot:transfer>
            <div>
              <span class="text-grey">{{ $t('term.rdm.goto') }}</span>
              <span class="tsfont-arrow-right text-grey"></span>
            </div>
          </template>
          <template v-slot:canTransfer="{ row }">
            <div>
              <span v-for="tostatus in getTargetList(row)" :key="tostatus[statusKey]" :style="{ color: tostatus.color }">
                <Checkbox
                  :key="checkboxVersion"
                  :value="hasRelation(row, tostatus)"
                  @on-change="
                    val => {
                      toggleStatusRel(val, row, tostatus);
                    }
                  "
                >
                  {{ tostatus.label }}
                </Checkbox>
              </span>
            </div>
          </template>
          <template slot="action" slot-scope="{ row, index }">
            <div v-if="row[statusKey]" class="tstable-action">
              <ul class="tstable-action-ul">
                <li v-if="index > 1" class="tsfont-arrow-up" @click="moveStatus(row, -1)">{{ $t('page.moveup') }}</li>
                <li v-if="index < finalStatusList.length - 1" class="tsfont-arrow-down" @click="moveStatus(row, 1)">{{ $t('page.movedown') }}</li>
                <li class="tsfont-edit" @click="editStatus(row)">{{ $t('page.edit') }}</li>
                <li class="tsfont-trash-o" @click="deleteStatus(row)">{{ $t('page.delete') }}</li>
              </ul>
            </div>
          </template>
          <template v-slot:expand="{ row }">
            <div>
              <div v-for="(statusrel, toindex) in getStatusRelList(row)" :key="toindex" class="grid">
                <div style="position: relative; text-align: right; line-height: 10px">
                  <div class="border-color-base border-v" :class="toindex == getStatusRelList(row).length - 1 ? 'half' : ''"></div>
                  <div class="border-color-base border-h"></div>
                  <div class="tsfont-drop-right text-grey border-arrow"></div>
                </div>
                <div class="padding-sm overflow" style="display: flex; align-items: center">
                  <span :style="{ color: getTarget(statusrel).color }">
                    <strong>{{ getTarget(statusrel).label }}</strong>
                  </span>
                </div>
                <div class="padding-sm" style="word-break: break-all; white-space: normal">
                  <span class="tsfont-setting cursor text-href" @click="currentStatusRel = statusrel">{{ $t('page.setting') }}</span>
                  <span v-if="getRequiredAttrList(statusrel).length > 0">
                    <Divider type="vertical" />
                    <span class="text-grey mr-sm">{{ $t('term.rdm.requiredattribute') }}</span>
                    <Tag v-for="(requiredAttr, rindex) in getRequiredAttrList(statusrel)" :key="rindex">
                      {{ getAttrLabel(requiredAttr) }}
                    </Tag>
                  </span>
                  <span v-if="!templateConfig && getAuthList(statusrel).length > 0">
                    <Divider type="vertical" />
                    <span class="text-grey mr-sm">{{ $t('page.auth') }}</span>
                    <Tag v-for="(auth, aindex) in getAuthList(statusrel)" :key="aindex">
                      {{ auth.text }}
                    </Tag>
                  </span>
                  <span v-if="!templateConfig && getUserList(statusrel).length > 0">
                    <Divider type="vertical" />
                    <span class="text-grey mr-sm">{{ $t('term.process.dealwithuser') }}</span>
                    <Tag v-for="(auth, aindex) in getUserList(statusrel)" :key="aindex">
                      {{ auth.text }}
                    </Tag>
                  </span>
                </div>
              </div>
            </div>
          </template>
        </TsTable>
      </div>
    </div>
    <StatusEditDialog
      v-if="isStatusEditShow"
      :status="currentStatus"
      :validateStatus="validateStatus"
      :appId="appId"
      @save="saveTemplateStatus"
      @close="closeStatusEditDialog"
    ></StatusEditDialog>
    <AppStatusRelConfigDialog
      v-if="currentStatusRel"
      :templateConfig="templateConfig"
      :fromLabel="getSource(currentStatusRel).label"
      :toLabel="getTarget(currentStatusRel).label"
      :projectId="projectId"
      :statusrel="currentStatusRel"
      @close="currentStatusRel = null"
    ></AppStatusRelConfigDialog>
  </div>
</template>
<script>
export default {
  name: '',
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsFormSwitch: () => import('@/resources/plugins/TsForm/TsFormSwitch'),
    StatusEditDialog: () => import('@/views/pages/rdm/project/edittab/components/app-status-edit-dialog.vue'),
    AppStatusRelConfigDialog: () => import('@/views/pages/rdm/project/edittab/components/app-statusrel-config-dialog.vue')
  },
  props: {
    projectId: { type: Number },
    appId: { type: Number },
    templateConfig: { type: Object }
  },
  data() {
    return {
      theadList: [
        { key: 'fromstatus', title: this.$t('term.rdm.initstatus') },
        { key: 'isStart', title: this.$t('term.rdm.isstart') },
        { key: 'isEnd', title: this.$t('term.rdm.isend') },
        { key: 'scope', title: this.$t('term.rdm.scope') },
        { key: 'transfer', title: '' },
        { key: 'canTransfer', title: this.$t('term.rdm.targetstatus') },
        { key: 'action' }
      ],
      // 模板直接使用当前应用的草稿列表，项目则从接口加载并即时提交。
      statusList: this.templateConfig ? this.templateConfig.statusList : [],
      statusRelList: this.templateConfig ? this.templateConfig.statusRelList : [],
      statusKey: this.templateConfig ? 'uuid' : 'id',
      fromKey: this.templateConfig ? 'fromStatusUuid' : 'fromStatusId',
      toKey: this.templateConfig ? 'toStatusUuid' : 'toStatusId',
      currentStatus: null,
      currentStatusRel: null,
      isStatusEditShow: false,
      checkboxVersion: 0
    };
  },
  created() {
    this.init();
  },
  methods: {
    // 模板没有项目或应用 ID，禁止调用项目接口。
    async init() {
      if (!this.templateConfig) {
        const [statuses, relations] = await Promise.all([
          this.$api.rdm.status.getStatusByAppId(this.appId),
          this.$api.rdm.status.getStatusRelByAppId(this.appId)
        ]);
        this.statusList = statuses.Return || [];
        this.statusRelList = relations.Return || [];
      }
      this.statusList.forEach(row => this.$set(row, '_expand', this.getStatusRelList(row).length > 0));
    },
    // 模板按数组顺序重新编号，项目维持独立的排序接口。
    async moveStatus(row, direction) {
      const index = this.statusList.indexOf(row);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= this.statusList.length) {
        return;
      }
      if (this.templateConfig) {
        this.statusList.splice(index, 1);
        this.statusList.splice(target, 0, row);
        this.sortTemplateStatuses();
        return;
      }
      const ids = this.statusList.map(status => status.id);
      ids.splice(index, 1);
      ids.splice(target, 0, row.id);
      const res = await this.$api.rdm.status.updateStatusSort(ids);
      if (res.Status === 'OK') {
        this.$Message.success(this.$t('message.savesuccess'));
        this.init();
      }
    },
    // 无状态行只参与流转，不计入排序。
    sortTemplateStatuses() {
      this.statusList.forEach((status, index) => this.$set(status, 'sort', index + 1));
    },
    // 起始状态至多一个，结束状态允许多个。
    async changeStatusType(row, type, value) {
      if (this.templateConfig && type === 'start' && value) {
        this.statusList.forEach(status => this.$set(status, 'isStart', 0));
      }
      this.$set(row, type === 'start' ? 'isStart' : 'isEnd', value);
      if (this.templateConfig) {
        return;
      }
      try {
        await this.$api.rdm.status.changeStatusType({ id: row.id, flag: !!value, type });
      } finally {
        this.init();
      }
    },
    // 读取流转配置中的授权对象。
    getAuthList(rel) {
      return rel.config?.authList || [];
    },
    // 读取流转处理人。
    getUserList(rel) {
      return rel.config?.userList || [];
    },
    // 读取流转必填属性。
    getRequiredAttrList(rel) {
      return rel.config?.requiredAttrList || [];
    },
    // 模板属性的显示名可能已在当前草稿中修改。
    getAttrLabel(attr) {
      const current = this.templateConfig?.attrList.find(item => item.name === attr.attrName);
      return current?.label || attr.attrLabel || attr.attrName;
    },
    // 旧状态没有作用范围时默认全部可用。
    getScopeText(scope) {
      const scopeMap = {
        original: this.$t('term.rdm.original'),
        copy: this.$t('term.rdm.copy'),
        all: this.$t('term.rdm.allavailable')
      };
      return scopeMap[scope] || scopeMap.all;
    },
    // 无状态可流向任意范围，普通状态需要存在交集。
    isScopeMatched(from, to) {
      return !from.scope || !to.scope || from.scope === 'all' || to.scope === 'all' || from.scope === to.scope;
    },
    // 同时保留不兼容的历史连线供用户手工取消。
    getTargetList(row) {
      return this.statusList.filter(target => row[this.statusKey] !== target[this.statusKey] && (this.isScopeMatched(row, target) || this.hasRelation(row, target)));
    },
    // 根据当前列表实时显示来源状态，兼容旧模板的字符串零。
    getSource(rel) {
      return this.statusByKey[rel[this.fromKey]] || {};
    },
    // 使用当前目标状态的名称和颜色，避免依赖流转中缓存的旧值。
    getTarget(rel) {
      return this.statusByKey[rel[this.toKey]] || {};
    },
    // 判断两个状态间是否已有流转。
    hasRelation(from, to) {
      return this.getStatusRelList(from).some(rel => rel[this.toKey] === to[this.statusKey]);
    },
    // 按来源分组读取流转，数字零与字符串零指向同一个分组。
    getStatusRelList(row) {
      return this.relationsBySource[row[this.statusKey]] || [];
    },
    // 状态标识须唯一，修改范围时不得使已有流转失效。
    validateStatus(status) {
      const key = status[this.statusKey];
      if (this.statusList.some(item => item[this.statusKey] !== key && item.name?.toLowerCase() === status.name?.toLowerCase())) {
        this.$Message.error(this.$t('message.targetisexists', { target: this.$t('page.uniquekey') }));
        return false;
      }
      if (key && this.statusRelList.some(rel =>
        (rel[this.fromKey] === key && !this.isScopeMatched(status, this.getTarget(rel))) ||
        (rel[this.toKey] === key && !this.isScopeMatched(this.getSource(rel), status))
      )) {
        this.$Message.error(this.$t('message.rdm.statusscopeconflict'));
        return false;
      }
      return true;
    },
    // 取消删除时恢复复选框，确认前保留原有配置。
    toggleStatusRel(checked, from, to) {
      if (checked) {
        return this.updateRelation(true, from, to);
      }
      this.$createDialog({
        title: this.$t('dialog.title.deleteconfirm'),
        content: this.$t('dialog.content.deleteconfirm', { target: this.$t('term.rdm.statusrel') }),
        btnType: 'error',
        'on-ok': dialog => this.updateRelation(false, from, to, dialog),
        'on-cancel': () => { this.checkboxVersion++; }
      });
    },
    // 项目提交成功后再更新表格，模板仅更新 UUID 关系。
    async updateRelation(checked, from, to, dialog) {
      const rel = { [this.fromKey]: from[this.statusKey], [this.toKey]: to[this.statusKey] };
      if (this.templateConfig) {
        if (checked) {
          rel.uuid = this.$utils.setUuid();
        }
      } else {
        rel.appId = this.appId;
        try {
          const res = await this.$api.rdm.status.toggleStatusRel({ ...rel, action: checked ? 'add' : 'delete' });
          if (!res.Return) {
            return;
          }
          rel.id = res.Return;
          this.$Message.success(this.$t('message.updatesuccess'));
        } finally {
          this.checkboxVersion++;
        }
      }
      if (checked) {
        this.statusRelList.push(rel);
      } else {
        const existing = this.getStatusRelList(from).find(item => item[this.toKey] === rel[this.toKey]);
        if (existing) {
          this.statusRelList.splice(this.statusRelList.indexOf(existing), 1);
        }
        dialog.isShow = false;
      }
      this.$set(from, '_expand', this.getStatusRelList(from).length > 0);
    },
    // 由弹窗维护独立副本，确认前不改动列表。
    editStatus(status) {
      this.currentStatus = status;
      this.isStatusEditShow = true;
    },
    // 模板状态使用 UUID 关联，保留编辑前的起止标记及排序。
    saveTemplateStatus(status) {
      if (status.uuid) {
        const index = this.statusList.findIndex(item => item.uuid === status.uuid);
        if (index >= 0) {
          this.$set(this.statusList, index, status);
        }
      } else {
        this.statusList.push({ ...status, uuid: this.$utils.setUuid(), isStart: 0, isEnd: 0, sort: this.statusList.length + 1 });
      }
    },
    // 项目保存成功后同步更新状态和关联展示。
    closeStatusEditDialog(needRefresh) {
      this.isStatusEditShow = false;
      this.currentStatus = null;
      if (needRefresh && !this.templateConfig) {
        this.init();
      }
    },
    // 删除模板状态的同时移除所有入边和出边，包括无状态的流转。
    deleteStatus(status) {
      this.$createDialog({
        title: this.$t('dialog.title.deleteconfirm'),
        content: this.$t('dialog.content.deleteconfirm', { target: this.$t('page.status') }),
        btnType: 'error',
        'on-ok': async dialog => {
          if (this.templateConfig) {
            const index = this.statusList.findIndex(item => item.uuid === status.uuid);
            if (index < 0) {
              dialog.isShow = false;
              return;
            }
            this.statusList.splice(index, 1);
            for (let i = this.statusRelList.length - 1; i >= 0; i--) {
              const rel = this.statusRelList[i];
              if (rel.fromStatusUuid === status.uuid || rel.toStatusUuid === status.uuid) {
                this.statusRelList.splice(i, 1);
              }
            }
            this.sortTemplateStatuses();
          } else {
            const res = await this.$api.rdm.status.deleteStatus(status.id);
            if (res.Status !== 'OK') {
              return;
            }
            this.$Message.success(this.$t('message.deletesuccess'));
          }
          dialog.isShow = false;
          this.init();
        }
      });
    }
  },
  computed: {
    // 按来源对关系建索引，避免整张矩阵反复扫描全部关系。
    relationsBySource() {
      const groups = Object.create(null);
      this.statusRelList.forEach(rel => {
        const key = rel[this.fromKey];
        if (!groups[key]) {
          groups[key] = [];
        }
        groups[key].push(rel);
      });
      return groups;
    },
    // 无状态为展示行，不写入模板状态集合。
    finalStatusList() {
      return [{ [this.statusKey]: 0, label: this.$t('page.nostatus'), name: '-', _expand: !!this.relationsBySource[0] }, ...this.statusList];
    },
    // 用当前模式下的状态标识解析关系两端。
    statusByKey() {
      const map = Object.create(null);
      this.finalStatusList.forEach(status => { map[status[this.statusKey]] = status; });
      return map;
    }
  }
};
</script>
<style lang="less" scoped>
.grid {
  display: grid;
  grid-template-columns: 50px 100px auto;
}
.border-v {
  border-left-style: dashed;
  border-left-width: 1.5px;
  position: absolute;
  top: 0px;
  left: 50%;
  height: 100%;
}
.border-v.half {
  height: 50% !important;
}
.border-arrow {
  position: absolute;
  top: calc(50% - 4px);
  right: -8px;
}
.border-h {
  border-top-style: dashed;
  border-top-width: 1.5px;
  position: absolute;
  top: 50%;
  left: 50%;
  width: 50%;
}
::v-deep .folder-tr > td {
  padding: 0px;
}
</style>
