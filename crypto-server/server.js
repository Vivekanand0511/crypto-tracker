const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.text()); 
app.use(express.json());


const MONGO_URI = "mongodb://vivek2005anand_db_user:VggEWI8DCOjeyi7S@ac-vw1gkou-shard-00-00.ynrplvk.mongodb.net:27017,ac-vw1gkou-shard-00-01.ynrplvk.mongodb.net:27017,ac-vw1gkou-shard-00-02.ynrplvk.mongodb.net:27017/crypto_app?ssl=true&replicaSet=atlas-e5mwfa-shard-0&authSource=admin&appName=CryptoCluster";

mongoose.connect(MONGO_URI)
    .then(() => console.log('✅ MongoDB Atlas Connected!'))
    .catch(err => console.log('Database Error:', err));

const watchlistSchema = new mongoose.Schema({
    user_name: String,
    coin_id: String,
    added_at: String
}, { collection: 'watchlist', versionKey: false });

const Watchlist = mongoose.model('Watchlist', watchlistSchema);
const cache = {};

app.get('/api/proxy', async (req, res) => {
    const endpoint = req.query.endpoint;
    if (!endpoint) return res.status(400).json({ error: "Missing endpoint parameter" });

    const now = Date.now();
    if (cache[endpoint] && (now - cache[endpoint].timestamp < 60000)) {
        return res.status(200).json(cache[endpoint].data);
    }
    try {
        const response = await axios.get(`https://api.coingecko.com/api/v3/${endpoint}`);
        cache[endpoint] = { data: response.data, timestamp: now };
        res.status(200).json(response.data);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch API" });
    }
});

app.post('/api/watchlist/add', async (req, res) => {
    try {
        const coinId = req.body;
        const existing = await Watchlist.findOne({ user_name: "Guest", coin_id: coinId });
        if (!existing) await Watchlist.create({ user_name: "Guest", coin_id: coinId, added_at: new Date().toISOString() });
        res.status(200).json({ status: "success" });
    } catch (error) { res.status(500).json({ error: "DB error" }); }
});

app.get('/api/watchlist/get', async (req, res) => {
    try {
        const docs = await Watchlist.find({ user_name: "Guest" });
        res.status(200).json({ watchlist: docs.map(doc => doc.coin_id) });
    } catch (error) { res.status(500).json({ error: "DB error" }); }
});

app.post('/api/watchlist/remove', async (req, res) => {
    try {
        await Watchlist.deleteOne({ user_name: "Guest", coin_id: req.body });
        res.status(200).json({ status: "success" });
    } catch (error) { res.status(500).json({ error: "DB error" }); }
});

app.listen(8080, () => console.log(`🚀 Express Backend running on http://localhost:8080`));