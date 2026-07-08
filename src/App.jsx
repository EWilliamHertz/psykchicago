import React, { useState, useMemo, useEffect } from 'react';
import { Trophy, Users, PlusCircle, Calendar, BarChart3, Filter, Settings, Trash2, ArrowLeft, UserPlus, Loader2, Lock, Unlock } from 'lucide-react';

export default function App() {
  const [games, setGames] = useState([]);
  const [roster, setRoster] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Auth State
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Roster Management State
  const [newRosterName, setNewRosterName] = useState('');

  // Player Profile / History View State
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  
  // Form States
  const [gameDate, setGameDate] = useState(new Date().toISOString().split('T')[0]);
  const [playerInput, setPlayerInput] = useState({ name: '', score: '' });
  const [currentFormPlayers, setCurrentFormPlayers] = useState({});
  const [explicitWinner, setExplicitWinner] = useState('');
  const [editingGameId, setEditingGameId] = useState(null);
  
  // Filtering Matchup Configurations
  const [matchupFilter, setMatchupFilter] = useState('all');

  // Fetch Database Data on Mount
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [gamesRes, rosterRes] = await Promise.all([
          fetch('/api/games'),
          fetch('/api/roster')
        ]);
        
        const gamesData = await gamesRes.json();
        const rosterData = await rosterRes.json();

        // Format PostgreSQL dates correctly
        const formattedGames = gamesData.map(g => ({
          ...g,
          date: new Date(g.date).toISOString().split('T')[0]
        }));

        setGames(formattedGames);
        setRoster(rosterData);
      } catch (error) {
        console.error("Failed to connect to NeonDB API:", error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  const allUniquePlayers = useMemo(() => {
    const playersSet = new Set(roster);
    games.forEach(g => Object.keys(g.players).forEach(p => playersSet.add(p)));
    return Array.from(playersSet);
  }, [games, roster]);

  const uniqueMatchups = useMemo(() => {
    const configs = new Set();
    games.forEach(g => {
      const sortedPlayers = Object.keys(g.players).sort().join(' vs ');
      configs.add(sortedPlayers);
    });
    return Array.from(configs);
  }, [games]);

  const displayedGames = useMemo(() => {
    if (selectedPlayer) {
      return games.filter(g => Object.keys(g.players).includes(selectedPlayer));
    }
    if (matchupFilter === 'all') return games;
    return games.filter(g => Object.keys(g.players).sort().join(' vs ') === matchupFilter);
  }, [games, matchupFilter, selectedPlayer]);

  const stats = useMemo(() => {
    const playerStats = {};
    displayedGames.forEach(g => {
      Object.keys(g.players).forEach(p => {
        if (selectedPlayer && p !== selectedPlayer) return;
        if (!playerStats[p]) {
          playerStats[p] = { wins: 0, totalGames: 0, totalPoints: 0, highestScore: 0 };
        }
        playerStats[p].totalGames += 1;
        playerStats[p].totalPoints += g.players[p];
        if (g.players[p] > playerStats[p].highestScore) {
          playerStats[p].highestScore = g.players[p];
        }
        if (g.winner === p) {
          playerStats[p].wins += 1;
        }
      });
    });
    return playerStats;
  }, [displayedGames, selectedPlayer]);

  const handleAddRosterPlayer = async (e) => {
    e.preventDefault();
    const cleanName = newRosterName.trim();
    if (!cleanName) return;
    
    if (roster.includes(cleanName)) {
      alert(`${cleanName} is already in the roster.`);
      return;
    }

    try {
      await fetch('/api/roster', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
        body: JSON.stringify({ name: cleanName })
      });
      setRoster([...roster, cleanName]);
      setNewRosterName('');
    } catch (err) {
      alert("Failed to save player to database.");
    }
  };

  const addPlayerToForm = () => {
    if (!playerInput.name.trim() || playerInput.score === '') return;
    setCurrentFormPlayers(prev => ({
      ...prev,
      [playerInput.name.trim()]: parseInt(playerInput.score, 10)
    }));
    setPlayerInput({ name: '', score: '' });
  };

  const handleEditGame = (game) => {
    setEditingGameId(game.id);
    setGameDate(game.date);
    setCurrentFormPlayers(game.players);
    setExplicitWinner(game.winner);
    setActiveTab('log-game');
    setSelectedPlayer(null);
  };

  const handleDeleteGame = async (id) => {
    if (window.confirm("Are you sure you want to permanently delete this game record?")) {
      try {
        await fetch(`/api/games/${id}`, { 
          method: 'DELETE',
          headers: { 'x-admin-password': adminPassword }
        });
        setGames(games.filter(g => g.id !== id));
      } catch (err) {
        alert("Failed to delete game from database.");
      }
    }
  };

  const removePlayerFromForm = (playerName) => {
    const updatedPlayers = { ...currentFormPlayers };
    delete updatedPlayers[playerName];
    setCurrentFormPlayers(updatedPlayers);
  };

  const handleSubmitGame = async (e) => {
    e.preventDefault();
    const playerNames = Object.keys(currentFormPlayers);
    if (playerNames.length < 2) {
      alert("A Chicago game requires at least 2 players!");
      return;
    }

    let finalWinner = explicitWinner;
    
    if (!finalWinner) {
      const sortedByScore = Object.entries(currentFormPlayers).sort((a, b) => b[1] - a[1]);
      if (sortedByScore[0][1] !== sortedByScore[1][1]) {
        finalWinner = sortedByScore[0][0];
      } else {
        alert("Scores are tied! Please manually select who successfully cleared the final out round.");
        return;
      }
    }

    const gameData = {
      date: gameDate,
      players: currentFormPlayers,
      winner: finalWinner
    };

    try {
      if (editingGameId) {
        const res = await fetch(`/api/games/${editingGameId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
          body: JSON.stringify(gameData)
        });
        const updatedGame = await res.json();
        updatedGame.date = new Date(updatedGame.date).toISOString().split('T')[0];
        setGames(games.map(g => g.id === editingGameId ? updatedGame : g));
      } else {
        const res = await fetch('/api/games', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
          body: JSON.stringify(gameData)
        });
        const newGame = await res.json();
        newGame.date = new Date(newGame.date).toISOString().split('T')[0];
        setGames([newGame, ...games]);
      }

      // Auto-add missing roster players to backend
      const newRosterAdditions = playerNames.filter(p => !roster.includes(p));
      if (newRosterAdditions.length > 0) {
        for (const p of newRosterAdditions) {
          await fetch('/api/roster', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-admin-password': adminPassword },
            body: JSON.stringify({ name: p })
          });
        }
        setRoster([...roster, ...newRosterAdditions]);
      }
      
      setCurrentFormPlayers({});
      setExplicitWinner('');
      setEditingGameId(null);
      setActiveTab('dashboard');
    } catch (err) {
      alert("Database error: Could not save the game.");
    }
  };

  const cancelEdit = () => {
    setCurrentFormPlayers({});
    setExplicitWinner('');
    setEditingGameId(null);
    setActiveTab('dashboard');
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    setSelectedPlayer(null);
    if (tab === 'log-game' && !editingGameId) {
      setCurrentFormPlayers({});
      setExplicitWinner('');
    }
  };
  
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-emerald-500 space-y-4">
        <Loader2 className="w-12 h-12 animate-spin" />
        <p className="text-slate-300 font-semibold tracking-wider uppercase text-sm">Connecting to Neon Database...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 p-4 md:p-8 animate-fade-in">
      {/* Header Context */}
      <header className="max-w-6xl mx-auto mb-8 flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-6 gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400 cursor-pointer" onClick={() => switchTab('dashboard')}>
            CHICAGO LEAGUE
          </h1>
          <p className="text-sm text-slate-400 mt-1">Psychiatric Ward Session Analysis & Performance Metrics</p>
        </div>
        
        {/* Navigation Tabs */}
        <div className="flex space-x-2 bg-slate-800 p-1 rounded-xl border border-slate-700">
          <button 
            onClick={() => switchTab('dashboard')}
            className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-2 ${activeTab === 'dashboard' ? 'bg-emerald-500 text-slate-900 shadow-lg' : 'text-slate-300 hover:bg-slate-700'}`}
          >
            <BarChart3 className="w-4 h-4" /> Analytics
          </button>
          {isUnlocked && (
            <>
              <button 
                onClick={() => switchTab('log-game')}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-2 ${activeTab === 'log-game' ? 'bg-emerald-500 text-slate-900 shadow-lg' : 'text-slate-300 hover:bg-slate-700'}`}
              >
                <PlusCircle className="w-4 h-4" /> {editingGameId ? 'Edit' : 'Log Game'}
              </button>
              <button 
                onClick={() => switchTab('settings')}
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-2 ${activeTab === 'settings' ? 'bg-emerald-500 text-slate-900 shadow-lg' : 'text-slate-300 hover:bg-slate-700'}`}
              >
                <Settings className="w-4 h-4" /> Settings
              </button>
            </>
          )}
          <button 
            onClick={() => isUnlocked ? setIsUnlocked(false) : setShowPasswordModal(true)}
            className="px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200 flex items-center gap-2 text-slate-300 hover:bg-slate-700"
          >
            {isUnlocked ? <Unlock className="w-4 h-4 text-emerald-400" /> : <Lock className="w-4 h-4 text-amber-400" />}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto">
        {activeTab === 'dashboard' && (
          <div className="space-y-8 animate-slide-up">
            
            {/* Player Profile Header or Filter System */}
            {selectedPlayer ? (
              <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex items-center justify-between">
                <div>
                  <button onClick={() => setSelectedPlayer(null)} className="text-emerald-400 hover:text-emerald-300 text-sm font-semibold flex items-center gap-2 mb-2 transition-colors">
                    <ArrowLeft className="w-4 h-4" /> Back to Full Matrix
                  </button>
                  <h2 className="text-2xl font-bold text-slate-100">{selectedPlayer}'s Career History</h2>
                </div>
                <div className="bg-slate-900 px-4 py-2 rounded-xl border border-slate-700 text-center">
                  <span className="block text-xs text-slate-400 uppercase tracking-wider">Total Games</span>
                  <span className="text-xl font-bold text-cyan-400">{displayedGames.length}</span>
                </div>
              </div>
            ) : (
              <div className="bg-slate-800 border border-slate-700 rounded-2xl p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div className="flex items-center gap-3">
                  <Filter className="text-cyan-400 w-5 h-5" />
                  <div>
                    <h3 className="font-semibold text-slate-200">Isolate Matchup Layout</h3>
                    <p className="text-xs text-slate-400">Instantly switch parameters between 1v1 layouts and multi-player setups.</p>
                  </div>
                </div>
                <select 
                  value={matchupFilter} 
                  onChange={(e) => setMatchupFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-200 px-4 py-2 rounded-xl focus:outline-none focus:border-emerald-500 text-sm w-full sm:w-auto"
                >
                  <option value="all">All Group Metrics Combined</option>
                  {uniqueMatchups.map(match => (
                    <option key={match} value={match}>{match} Configuration</option>
                  ))}
                </select>
              </div>
            )}

            {/* Performance Specifications Matrix */}
            <section>
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-slate-300">
                <BarChart3 className="text-emerald-400 w-5 h-5" /> {selectedPlayer ? 'Individual Analytics' : 'Live Analytical Matrix'}
              </h2>
              <p className="text-xs text-slate-400 mb-4 -mt-2">Click any player card to isolate their history.</p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {Object.keys(stats).length === 0 ? (
                  <div className="col-span-3 text-center py-8 text-slate-500 border border-dashed border-slate-800 rounded-2xl">
                    No matching matchup configurations located in active registry.
                  </div>
                ) : (
                  Object.entries(stats).map(([name, data]) => {
                    const winRate = ((data.wins / data.totalGames) * 100).toFixed(1);
                    const avgScore = (data.totalPoints / data.totalGames).toFixed(1);
                    return (
                      <div 
                        key={name} 
                        onClick={() => setSelectedPlayer(name)}
                        className={`bg-gradient-to-b from-slate-800 to-slate-850 border border-slate-700/70 rounded-2xl p-6 relative overflow-hidden shadow-xl transition-all duration-200 cursor-pointer hover:-translate-y-1 ${selectedPlayer === name ? 'ring-2 ring-emerald-500' : 'hover:border-emerald-500/50'}`}
                      >
                        <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-bl-full pointer-events-none" />
                        <div className="flex justify-between items-center mb-4">
                          <h3 className="text-lg font-bold text-white tracking-wide">{name}</h3>
                          <span className="bg-slate-900 border border-slate-700 text-xs px-2.5 py-1 rounded-full font-mono text-cyan-400">
                            {data.totalGames} Games
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-4 mt-2">
                          <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/30">
                            <span className="text-xs text-slate-400 block mb-0.5">Win Rate</span>
                            <span className="text-xl font-extrabold text-emerald-400">{winRate}%</span>
                            <span className="text-[10px] text-slate-500 block">{data.wins} matches won</span>
                          </div>
                          <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/30">
                            <span className="text-xs text-slate-400 block mb-0.5">Avg Score</span>
                            <span className="text-xl font-extrabold text-cyan-400">{avgScore}</span>
                          </div>
                          <div className="bg-slate-900/60 p-3 rounded-xl border border-slate-700/30 col-span-2 flex justify-between items-center">
                            <span className="text-xs text-slate-400">Total points:</span>
                            <span className="text-sm font-bold text-amber-400 font-mono">{data.totalPoints} pts</span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* Historical Game Records */}
            <section>
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-slate-300">
                <Trophy className="text-amber-400 w-5 h-5" /> Verified Match Records
              </h2>
              <div className="bg-slate-800 border border-slate-700 rounded-2xl overflow-hidden shadow-2xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-900/80 border-b border-slate-700 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        <th className="p-4">Date</th>
                        <th className="p-4">Matchup Matrix & Line Scores</th>
                        <th className="p-4 text-right">Declared Winner</th>
                        <th className="p-4 text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-700/50">
                      {displayedGames.map((game) => (
                        <tr key={game.id} className="hover:bg-slate-750/40 transition-colors duration-150">
                          <td className="p-4 text-sm text-slate-300 font-mono whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-slate-500" />
                              {game.date}
                            </div>
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-2">
                              {Object.entries(game.players).map(([player, score]) => (
                                <span 
                                  key={player} 
                                  onClick={(e) => { e.stopPropagation(); setSelectedPlayer(player); }}
                                  className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium border transition-colors ${game.winner === player ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20' : 'bg-slate-900/80 border-slate-700 text-slate-300 hover:border-slate-500'}`}
                                >
                                  <span className="font-semibold">{player}:</span>
                                  <span className="font-mono">{score}</span>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-4 text-right">
                            <span 
                              onClick={() => setSelectedPlayer(game.winner)}
                              className="cursor-pointer inline-flex items-center gap-1 bg-amber-400/10 border border-amber-400/20 text-amber-400 hover:bg-amber-400/20 px-3 py-0.5 rounded-full text-xs font-bold shadow-sm transition-colors"
                            >
                              👑 {game.winner}
                            </span>
                          </td>
                          <td className="p-4 text-center">
                            {isUnlocked ? (
                              <div className="flex items-center justify-center gap-2">
                                <button 
                                  onClick={() => handleEditGame(game)}
                                  className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-200 px-3 py-1.5 rounded-lg transition-colors border border-slate-600"
                                >
                                  Edit
                                </button>
                                <button 
                                  onClick={() => handleDeleteGame(game.id)}
                                  className="text-xs bg-red-900/40 hover:bg-red-800 text-red-300 px-3 py-1.5 rounded-lg transition-colors border border-red-800/50 flex items-center"
                                  title="Delete Game"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-600">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {displayedGames.length === 0 && (
                         <tr>
                           <td colSpan="4" className="p-8 text-center text-slate-500">No match records found.</td>
                         </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="max-w-2xl mx-auto space-y-6 animate-slide-up">
            <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 md:p-8 shadow-2xl">
              <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-200">
                <Users className="text-cyan-400 w-5 h-5" /> Roster Management
              </h2>
              
              <form onSubmit={handleAddRosterPlayer} className="mb-8">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Register New Player to Roster</label>
                <div className="flex gap-3">
                  <input 
                    type="text" 
                    placeholder="Enter player name..." 
                    value={newRosterName}
                    onChange={(e) => setNewRosterName(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:border-cyan-500 text-sm"
                  />
                  <button 
                    type="submit"
                    className="bg-cyan-500 hover:bg-cyan-400 text-slate-900 font-bold px-6 py-2 rounded-xl transition duration-150 shadow-lg flex items-center gap-2"
                  >
                    <UserPlus className="w-4 h-4" /> Add
                  </button>
                </div>
              </form>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Current Active Roster</label>
                <div className="flex flex-wrap gap-2">
                  {allUniquePlayers.map(player => (
                    <div key={player} className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 flex items-center gap-2">
                      <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
                      <span className="text-slate-200 font-medium">{player}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-4">Note: Players are permanently added to the roster automatically when they are logged in a game.</p>
              </div>
            </div>
          </div>
        )}

        {/* LOG GAME ENTRY SYSTEM */}
        {activeTab === 'log-game' && (
          <div className="max-w-2xl mx-auto bg-slate-800 border border-slate-700 rounded-2xl p-6 md:p-8 shadow-2xl animate-slide-up">
            <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-200">
              <PlusCircle className="text-emerald-400 w-5 h-5" /> {editingGameId ? 'Edit Session Log' : 'Commit Session Log'}
            </h2>
            <form onSubmit={handleSubmitGame} className="space-y-6">
              
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Match Date</label>
                <input 
                  type="date" 
                  value={gameDate}
                  onChange={(e) => setGameDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-500 text-sm font-mono"
                  required
                />
              </div>

              {/* Dynamic Roster Construction Sub-form */}
              <div className="border-t border-b border-slate-700/60 py-4 my-4">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Build Match Roster</label>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <input 
                    type="text" 
                    list="player-list"
                    placeholder="Player Name (e.g., Anton)" 
                    value={playerInput.name}
                    onChange={(e) => setPlayerInput(prev => ({ ...prev, name: e.target.value }))}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 text-sm"
                  />
                  <datalist id="player-list">
                    {allUniquePlayers.map(player => (
                      <option key={player} value={player} />
                    ))}
                  </datalist>
                  <input 
                    type="number" 
                    placeholder="Final Score (e.g., 52)" 
                    value={playerInput.score}
                    onChange={(e) => setPlayerInput(prev => ({ ...prev, score: e.target.value }))}
                    className="bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 text-sm font-mono"
                  />
                </div>
                <button 
                  type="button" 
                  onClick={addPlayerToForm}
                  className="w-full bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold py-1.5 rounded-xl text-xs transition duration-150 border border-slate-600"
                >
                  + Append Player Entry to Active Set
                </button>

               {/* Visible staging area */}
                {Object.keys(currentFormPlayers).length > 0 && (
                  <div className="mt-4 bg-slate-900/50 rounded-xl p-3 border border-slate-700/40">
                    <span className="text-xs text-slate-400 block mb-2 font-medium">Staged Competitors:</span>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(currentFormPlayers).map(([p, s]) => (
                        <span key={p} className="bg-slate-800 border border-slate-700 text-xs px-2.5 py-1 rounded-lg flex items-center gap-2 group cursor-pointer hover:bg-red-900/40 hover:border-red-500/50 transition-colors" onClick={() => removePlayerFromForm(p)} title={`Remove ${p}`}>
                          <span className="font-semibold text-slate-300 group-hover:text-red-200">{p}:</span>
                          <span className="text-emerald-400 font-mono group-hover:text-red-300">{s}</span>
                          <span className="text-red-500 ml-1 opacity-0 group-hover:opacity-100">×</span>
                        </span>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-2">Click a player tag to remove them from the roster.</p>
                  </div>
                )}
              </div>

              {/* Tiebreaker Override Controller */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  Tie-Break Manual Resolution Override
                </label>
                <p className="text-[11px] text-slate-500 mb-2">
                  If two players end on equal high points (e.g., 52-52) but one player successfully called out to take the round win, identify that winner explicitly below.
                </p>
                <select
                  value={explicitWinner}
                  onChange={(e) => setExplicitWinner(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-slate-200 focus:outline-none focus:border-emerald-500 text-sm"
                >
                  <option value="">Auto-Detect Winner (Uses Higher Score Line)</option>
                  {Object.keys(currentFormPlayers).map(name => (
                    <option key={name} value={name}>Force Manual Win Flag to: {name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3">
                <button 
                  type="submit"
                  className="flex-1 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-900 font-bold py-3 rounded-xl transition duration-150 shadow-lg"
                >
                  {editingGameId ? 'Update Session Parameters' : 'Publish Session Parameters to Register'}
                </button>
                {editingGameId && (
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-3 px-6 rounded-xl transition duration-150 shadow-lg border border-slate-600"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </main>

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 animate-fade-in">
          <div className="bg-slate-800 border border-slate-700 p-6 rounded-2xl shadow-2xl max-w-md w-full animate-slide-up">
            <h3 className="text-xl font-bold mb-4 flex items-center gap-2 text-slate-200">
              <Lock className="text-amber-400 w-5 h-5" /> Admin Access
            </h3>
            <p className="text-sm text-slate-400 mb-4">Enter the administrator password to unlock editing capabilities.</p>
            <form onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await fetch('/api/verify-password', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ password: passwordInput })
                });
                if (res.ok) {
                  setAdminPassword(passwordInput);
                  setIsUnlocked(true);
                  setShowPasswordModal(false);
                  setPasswordInput('');
                } else {
                  alert('Incorrect password');
                }
              } catch (err) {
                alert('Verification failed');
              }
            }}>
              <input 
                type="password" 
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Password"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2 text-slate-200 focus:outline-none focus:border-emerald-500 mb-4"
                autoFocus
              />
              <div className="flex gap-3 justify-end">
                <button 
                  type="button" 
                  onClick={() => {
                    setShowPasswordModal(false);
                    setPasswordInput('');
                  }}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-slate-300 hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-900 transition-colors"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}