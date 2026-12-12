import axios from '../../http';

const projecttemplate = {
  searchProjectTemplate(params) {
    return axios.post('/api/rest/rdm/projecttemplate/search', params);
  },
  getProjectTemplateById(id) {
    return axios.post('/api/rest/rdm/projecttemplate/get', { id: id });
  },
  // 模板没有项目 ID，按目标层级及应用类型读取通知分类与默认策略。
  getNotifyPolicyConfig(params) {
    return axios.post('/api/rest/rdm/projecttemplate/notify/policy/config/get', params);
  },
  saveTemplateFromProject(params) {
    return axios.post('/api/rest/rdm/projecttemplate/savefromproject', params);
  },
  saveProjectTemplate(params) {
    return axios.post('/api/rest/rdm/projecttemplate/save', params);
  },
  deleteProjectTemplate(id) {
    return axios.post('/api/rest/rdm/projecttemplate/delete', { id: id });
  }
};
export default projecttemplate;
