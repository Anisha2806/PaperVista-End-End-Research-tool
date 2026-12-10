import axios from "axios";

const API_BASE = "https://papervista.kgisl.in";

export const getTopics = async (uid) =>
  axios.get(`${API_BASE}/library/topics`, { params: { uid } });

export const createTopic = async (uid, topic_name) =>
  axios.post(`${API_BASE}/library/topics`, null, {
    params: { uid, topic_name },
  });

export const getPapers = async (uid, topicId) =>
  axios.get(`${API_BASE}/library/topics/${topicId}/papers`, {
    params: { uid },
  });

export const deleteTopic = async (uid, topicId) =>
  axios.delete(`${API_BASE}/library/topics/${topicId}`, {
    params: { uid },
  });

export const savePaper = async (uid, topicId, title, url, source) =>
  axios.post(`${API_BASE}/library/papers`, null, {
    params: {
      uid,
      topic_id: topicId,
      paper_title: title,
      paper_url: url,
      source
    },
  });

export const deletePaper = async (uid, paperId) =>
  axios.delete(`${API_BASE}/library/papers/${paperId}`, {
    params: { uid },
  });

