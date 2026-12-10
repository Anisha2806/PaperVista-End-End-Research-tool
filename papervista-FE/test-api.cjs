const https = require('https');

const data = JSON.stringify({
  query: "get 5 research paper before year 2020 and its downloadable pdf url on the topic ai in coal industry",
  uid: "aUrAc2bO9ONE6BNbKW4TFvRadnQ2",
  session_id: null
});

const options = {
  hostname: 'https://papervista.kgisl.in/docs',
  port: 443,
  path: '/research',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': data.length
  }
};

const req = https.request(options, (res) => {
  console.log(`STATUS: ${res.statusCode}`);
  console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
  res.setEncoding('utf8');
  res.on('data', (chunk) => {
    console.log(`BODY: ${chunk}`);
  });
});

req.on('error', (e) => {
  console.error(`problem with request: ${e.message}`);
});

req.write(data);
req.end();