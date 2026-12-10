
import fetch from 'node-fetch';

const API_BASE_URL = 'https://papervista.kgisl.in/docs';

async function testSearch(query) {
  console.log(`Testing query: "${query}"`);
  try {
    const response = await fetch(`${API_BASE_URL}/research`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: query,
        uid: "aUrAc2bO9ONE6BNbKW4TFvRadnQ2",
        session_id: null,
      }),
    });

    const text = await response.text();
    console.log(`Status: ${response.status} ${response.statusText}`);
    try {
      const data = JSON.parse(text);
      console.log('Response (JSON):', JSON.stringify(data, null, 2).substring(0, 500) + '...');
    } catch (e) {
      console.log('Response (Text):', text.substring(0, 500));
    }
  } catch (error) {
    console.error('Error:', error);
  }
}

// Test the simple query that worked before (implied)
testSearch("ai in coal industry");

// Test the failing query
testSearch("get 5 research paper before year 2020 and its downloadable pdf url on the topic ai in coal industry");
