const path = require('path');
const express = require('express');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules/three')));
app.use('/vendor/qrcode-generator', express.static(path.join(__dirname, 'node_modules/qrcode-generator/dist')));
app.use(express.static(__dirname));

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
