<template>
  <div>
    <div v-if="prompt">
      <p v-if="loaded">{{ $t('term.rdm.templatesync.prompt', {count: table.rowNum}) }}</p>
      <p v-else>{{ loading ? $t('page.loadingtip') : $t('term.rdm.templatesync.failedload') }}</p>
    </div>
    <template v-else>
      <Alert v-if="!request.template" show-icon>{{ $t('term.rdm.templatesync.savedonly') }}</Alert>
      <Row class="mb-md" :gutter="12">
        <Col span="16">
          <Button class="mr-xs" :disabled="loading || !table.rowNum" @click="selectMatching(false)">{{ $t('term.rdm.templatesync.selectall') }}</Button>
          <Button class="mr-xs" :disabled="loading || !table.rowNum" @click="selectMatching(true)">{{ $t('term.rdm.templatesync.onlychanges') }}</Button>
          <Button :disabled="loading" @click="ids = []">{{ $t('page.clearselect') }}</Button>
        </Col>
        <Col span="8">
          <TsFormInput
            v-model="keyword"
            :disabled="loading"
            :maxlength="100"
            :placeholder="$t('page.project')"
            border="border"
            search
            @on-search="search()"
          ></TsFormInput>
        </Col>
      </Row>
      <TsTable
        v-model="ids"
        v-bind="table"
        :fixedHeader="false"
        :theadList="columns"
        :loading="loading"
        keyName="id"
        multiple
        selectedRemain
        @changeCurrent="search"
        @changePageSize="search(1, $event)"
      >
        <template v-slot:isClosed="{row}">
          <span v-if="row.isClosed" class="text-grey">{{ $t('term.rdm.isclosed') }}</span>
          <span v-else class="text-success">{{ $t('term.rdm.isopened') }}</span>
        </template>
        <template v-slot:difference="{row}">
          <span v-if="row.isClosed">—</span>
          <span v-else-if="counts[row.id] != null">{{ counts[row.id] }}</span>
          <a v-else @click.stop="preview([row.id], false)">{{ $t('page.preview') }}</a>
        </template>
      </TsTable>
      <div class="text-tip mt-md">{{ $t('term.rdm.templatesync.picked', {count: ids.length}) }}</div>
    </template>
    <Alert v-if="busy" class="mt-md" type="warning">{{ $t('term.rdm.templatesync.busy') }}</Alert>
  </div>
</template>
<script>
export default {
  components: {
    TsTable: () => import('@/resources/components/TsTable/TsTable.vue'),
    TsFormInput: () => import('@/resources/plugins/TsForm/TsFormInput')
  },
  props: {
    request: { type: Object, required: true },
    prompt: Boolean
  },
  data() {
    return {
      keyword: '',
      filter: '',
      loading: false,
      loaded: false,
      busy: false,
      table: { currentPage: 1, pageSize: 10, tbodyList: [], rowNum: 0 },
      ids: [],
      counts: {},
      columns: [
        { key: 'selection' },
        { key: 'name', title: this.$t('page.project') },
        { key: 'owner', title: this.$t('page.owner') },
        { key: 'isClosed', title: this.$t('page.status') },
        { key: 'difference', title: this.$t('term.rdm.templatesync.differences') }
      ]
    };
  },
  created() {
    this.search();
  },
  methods: {
    // 搜索和全选共用同一个已提交的过滤条件。
    async fetchPage(currentPage, pageSize, keyword) {
      const res = await this.$api.rdm.projecttemplate.searchSyncProjects({ templateId: this.request.templateId, currentPage, pageSize, keyword });
      if (res.Status !== 'OK') return;
      this.busy = !!res.Return.busy;
      return res.Return;
    },
    async search(currentPage = 1, pageSize = this.table.pageSize) {
      if (this.loading) return;
      this.loading = true;
      try {
        const keyword = this.keyword;
        const result = await this.fetchPage(currentPage, pageSize, keyword);
        if (!result || this._isDestroyed) return;
        this.filter = keyword;
        this.loaded = true;
        this.table = { currentPage, pageSize, rowNum: result.rowNum, tbodyList: result.tbodyList.map(row => ({ ...row, isDisabled: !!row.isClosed })) };
        if (this.prompt && !result.rowNum) this.$emit('saveOnly');
      } finally {
        this.loading = false;
      }
    },
    // 跨页按需加载项目，分批比较，避免一次性获取所有项目完整配置。
    async selectMatching(onlyChanges) {
      if (this.loading) return;
      this.loading = true;
      try {
        const ids = new Set();
        let current = 1;
        while (!this._isDestroyed) {
          const result = await this.fetchPage(current, 100, this.filter);
          if (!result) return;
          const opened = result.tbodyList.filter(row => !row.isClosed).map(row => row.id);
          if (onlyChanges && !(await this.fetchPreview(opened))) return;
          opened.forEach(id => {
            if (!onlyChanges || this.counts[id]) ids.add(id);
          });
          if (!result.tbodyList.length || current * 100 >= result.rowNum) break;
          current++;
        }
        this.ids = [...ids];
        this.table.tbodyList.forEach(row => { row._selected = ids.has(row.id); });
      } finally {
        this.loading = false;
      }
    },
    async fetchPreview(ids, collect) {
      for (let start = 0; start < ids.length; start += 10) {
        if (this._isDestroyed) return false;
        const projects = ids.slice(start, start + 10).map(projectId => ({ projectId, selected: [], bindings: {} }));
        const res = await this.$api.rdm.projecttemplate.previewSync({ ...this.request, projects });
        if (res.Status !== 'OK') return false;
        res.Return.projects.forEach(project => {
          this.$set(this.counts, project.projectId, project.items.length);
          if (collect) collect.push(project);
        });
      }
      return true;
    },
    async preview(ids = this.ids, proceed = true) {
      if (this.loading) return;
      this.loading = true;
      try {
        const selected = [];
        if (await this.fetchPreview(ids, selected) && proceed && selected.length) this.$emit('preview', selected);
      } finally {
        this.loading = false;
      }
    }
  },
  computed: {
    ready() {
      return !this.loading && this.loaded && !this.busy && (this.prompt || !!this.ids.length);
    }
  },
  watch: {
    // 由父组件控制同步提示和步骤条的可用状态。
    ready: {
      immediate: true,
      handler(value) {
        this.$emit('ready', value);
      }
    }
  }
};
</script>
