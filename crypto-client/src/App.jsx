import { useState, useEffect, useRef } from 'react';
import Chart from 'chart.js/auto';
import axios from 'axios';

export default function App() {
  const [started, setStarted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [trending, setTrending] = useState([]);
  const [watchlist, setWatchlist] = useState([]);
  const [currentCoin, setCurrentCoin] = useState(null);
  const [price, setPrice] = useState('₹0.00');
  const [prediction, setPrediction] = useState(null);
  
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  const API_URL = 'http://localhost:8080/api';

  useEffect(() => {
    if (started) {
      fetchTrending();
      fetchWatchlist();
    }
  }, [started]);

  const fetchWatchlist = async () => {
    try {
      const res = await axios.get(`${API_URL}/watchlist/get`);
      setWatchlist(res.data.watchlist || []);
    } catch (e) { console.error("Watchlist error", e); }
  };

  const fetchTrending = async () => {
    try {
      const endpoint = encodeURIComponent('search/trending');
      const res = await axios.get(`${API_URL}/proxy?endpoint=${endpoint}`);
      const coins = res.data.coins.map(c => c.item);
      setTrending(coins);
      if (coins.length > 0) loadChartData(coins[0].id, coins[0].name);
    } catch (e) {}
  };

  const handleSearchInput = async (query) => {
    setSearchQuery(query);
    if (query.trim().length < 2) return setSuggestions([]);
    try {
      const endpoint = encodeURIComponent(`search?query=${query}`);
      const res = await axios.get(`${API_URL}/proxy?endpoint=${endpoint}`);
      setSuggestions(res.data.coins.slice(0, 5));
    } catch (e) {}
  };

  const searchCoin = async () => {
    setSuggestions([]);
    if (!searchQuery) return;
    try {
      const endpoint = encodeURIComponent(`search?query=${searchQuery}`);
      const res = await axios.get(`${API_URL}/proxy?endpoint=${endpoint}`);
      if (res.data.coins.length > 0) {
        loadChartData(res.data.coins[0].id, res.data.coins[0].name);
      }
    } catch (e) {}
  };

  const loadChartData = async (coinId, coinName) => {
    setCurrentCoin({ id: coinId, name: coinName });
    setPrice("Loading...");
    setPrediction(null);

    try {
      const endpoint = encodeURIComponent(`coins/${coinId}/market_chart?vs_currency=inr&days=30`);
      const res = await axios.get(`${API_URL}/proxy?endpoint=${endpoint}`);
      
      const prices = res.data.prices;
      const labels = prices.map(p => new Date(p[0]).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }));
      const values = prices.map(p => p[1]);

      setPrice(`₹${values[values.length - 1].toLocaleString('en-IN', { maximumFractionDigits: 4 })}`);
      
      const recent = values.slice(-10); 
      const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
      setPrediction(values[values.length - 1] > avg ? 'Inflate' : 'Deflate');

      renderChart(labels, values, coinName);
    } catch (e) {
      setPrice("Data unavailable");
      if (chartInstance.current) chartInstance.current.destroy();
    }
  };

  const renderChart = (labels, data, coinName) => {
    if (chartInstance.current) chartInstance.current.destroy();
    if (!chartRef.current) return;
    
    const ctx = chartRef.current.getContext('2d');
    
    let gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(16, 185, 129, 0.5)');
    gradient.addColorStop(1, 'rgba(16, 185, 129, 0.0)');

    chartInstance.current = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: [{ label: coinName, data, borderColor: '#10b981', backgroundColor: gradient, fill: true, pointRadius: 0 }] },
      options: { 
        responsive: true, 
        maintainAspectRatio: false, 
        plugins: { legend: { display: false } }, 
        scales: { 
          // Turning the X-axis dates back on!
          x: { 
            display: true, 
            grid: { display: false },
            ticks: { color: '#94a3b8', maxTicksLimit: 7 } // Limits to 7 dates so they don't overlap
          },
          y: {
            grid: { color: '#334155' },
            ticks: { color: '#94a3b8' }
          }
        } 
      }
    });
  };

  const toggleWatchlist = async (coinId, e) => {
    if(e) e.stopPropagation();
    const isSaved = watchlist.includes(coinId);
    try {
      await axios.post(`${API_URL}/watchlist/${isSaved ? 'remove' : 'add'}`, coinId, { headers: { 'Content-Type': 'text/plain' } });
      fetchWatchlist();
    } catch (e) { alert("Database action failed"); }
  };

  if (!started) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-slate-100 font-sans m-0 p-0 w-full h-full absolute top-0 left-0">
        <h1 className="text-6xl font-bold text-emerald-400 mb-6 tracking-wider shadow-emerald-500/20 drop-shadow-2xl">CryptoTracker</h1>
        <button onClick={() => setStarted(true)} className="bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-bold py-4 px-10 rounded-full text-xl transition-all hover:scale-105 mt-8">Let's Begin</button>
      </div>
    );
  }

  return (
    // Added absolute positioning to force it to take up the full browser window
    <div className="bg-slate-900 text-slate-100 font-sans min-h-screen p-6 w-full absolute top-0 left-0 m-0">
      <div className="w-full px-2 lg:px-8 mx-auto flex flex-col gap-6">
        
        <div className="flex flex-col md:flex-row justify-between items-center bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl">
          <h2 className="text-3xl font-bold text-emerald-400">Market Explorer</h2>
          <div className="flex gap-2 relative mt-4 md:mt-0 w-full md:w-auto">
            <div className="relative w-full md:w-72">
              <input type="text" value={searchQuery} onChange={(e) => handleSearchInput(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && searchCoin()} placeholder="Search crypto..." className="bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 w-full focus:outline-none focus:border-emerald-500" />
              {suggestions.length > 0 && (
                <div className="absolute z-10 w-full bg-slate-800 border border-slate-600 rounded-lg mt-1 max-h-60 overflow-hidden shadow-2xl">
                  {suggestions.map(s => (
                    <div key={s.id} onClick={() => { setSearchQuery(s.name); searchCoin(); }} className="flex items-center gap-2 p-3 hover:bg-slate-700 cursor-pointer">
                      <img src={s.thumb} className="w-6 h-6 rounded-full" /> <span className="text-sm font-semibold">{s.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button onClick={searchCoin} className="bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-bold px-6 py-2 rounded-lg">Search</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl flex flex-col h-full min-h-[400px]">
            <div className="flex justify-between items-start mb-4">
              <div>
                <div className="flex items-center gap-3">
                  <h3 className="text-2xl font-bold capitalize">{currentCoin ? currentCoin.name : "Select a coin"}</h3>
                  {currentCoin && (
                    <button onClick={() => toggleWatchlist(currentCoin.id)} className="bg-slate-700 text-emerald-400 font-bold text-sm px-3 py-1 rounded-full hover:bg-slate-600 border border-slate-600">
                      {watchlist.includes(currentCoin.id) ? 'Saved' : 'Save'}
                    </button>
                  )}
                </div>
                <p className={`text-3xl font-mono font-bold mt-1 ${price === 'Data unavailable' ? 'text-red-400' : 'text-emerald-300'}`}>{price}</p>
              </div>
              {prediction && price !== 'Data unavailable' && (
                <div className="bg-slate-900 border border-slate-600 px-4 py-2 rounded-lg text-center">
                  <span className="text-xs text-slate-400 uppercase">AI Forecast</span>
                  <p className={`font-bold text-lg mt-1 ${prediction === 'Inflate' ? 'text-emerald-400' : 'text-red-400'}`}>Expected to {prediction}</p>
                </div>
              )}
            </div>
            
            <div className="flex-grow relative w-full h-[300px] flex items-center justify-center">
              {price === 'Data unavailable' ? (
                <p className="text-slate-500 italic">Chart cannot be displayed.</p>
              ) : (
                <canvas ref={chartRef}></canvas>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl flex-1">
              <h3 className="text-xl font-bold text-emerald-400 mb-4 pb-2 border-b border-slate-700">My Watchlist</h3>
              <div className="flex flex-col gap-2">
                {watchlist.length === 0 ? <p className="text-slate-400 text-sm">No coins saved.</p> : 
                  watchlist.map(id => (
                    <div key={id} className="text-slate-200 capitalize p-2 bg-slate-900 rounded-lg flex justify-between items-center border border-slate-700 cursor-pointer hover:bg-slate-700" onClick={() => loadChartData(id, id)}>
                      <span>{id}</span>
                      <button onClick={(e) => toggleWatchlist(id, e)} className="text-red-400 hover:text-red-300 font-bold px-2 rounded hover:bg-slate-600">✕</button>
                    </div>
                  ))
                }
              </div>
            </div>

            <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl flex-1">
              <h3 className="text-xl font-bold text-emerald-400 mb-4 pb-2 border-b border-slate-700">Trending</h3>
              <div className="flex flex-col gap-3 overflow-y-auto max-h-[300px] pr-2">
                {trending.map(coin => (
                  <div key={coin.id} onClick={() => loadChartData(coin.id, coin.name)} className="flex items-center gap-3 p-3 bg-slate-700/50 hover:bg-slate-700 rounded-xl cursor-pointer">
                    <img src={coin.thumb} className="w-8 h-8 rounded-full" />
                    <div className="flex flex-col leading-tight">
                      <span className="font-bold">{coin.name}</span>
                      <span className="text-xs text-slate-400 uppercase">{coin.symbol}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}