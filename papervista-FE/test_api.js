
import axios from 'axios';

const API_BASE = "https://papervista.kgisl.in/docs";
const uid = "aUrAc2bO9ONE6BNbKW4TFvRadnQ2";

async function testApi() {
  try {
    console.log("Fetching topics...");
    const topicsRes = await axios.get(`${API_BASE}/library/topics`, { params: { uid } });
    console.log("Topics response data:", JSON.stringify(topicsRes.data, null, 2));

    const topicName = `test-topic-${Date.now()}`;
    console.log(`Creating topic: ${topicName}...`);
    const createRes = await axios.post(`${API_BASE}/library/topics`, null, {
      params: { uid, topic_name: topicName },
    });
    console.log("Create topic response data:", JSON.stringify(createRes.data, null, 2));

  } catch (error) {
    console.error("Error:", error.message);
    if (error.response) {
      console.error("Response data:", error.response.data);
    }
  }
}

testApi();
