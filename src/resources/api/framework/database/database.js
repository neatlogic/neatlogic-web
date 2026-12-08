import axios from '../../http';

const database = {
  searchDatabaseList(params) {
    return axios.post('/api/rest/database/search', params);
  },
  getDatabaseById(params) {
    return axios.post('/api/rest/database/get', params);
  },
  deleteDatabaseById(params) {
    return axios.post('/api/rest/database/delete', params);
  },
  saveDatabase(params) {
    return axios.post('/api/rest/database/save', params);
  },
  testDatabaseById(params) {
    return axios.post('/api/rest/database/test', params);
  },
  // 查询使用独立等待上限，业务及校验错误在弹框内展示，其他错误沿用全局处理。
  queryDatabase(params) {
    return axios.post('/api/rest/database/query', params, { timeout: 60000, localBusinessError: true });
  }
};

export default database;
