
    document.addEventListener('DOMContentLoaded', () => {
      const video = document.getElementById('videoPlayer');
      const overlay = document.getElementById('overlay');
      const questionText = document.getElementById('question-text');
      const optionsContainer = document.getElementById('options-container');
      const continueBtn = document.getElementById('continue-btn');
      const retryBtn = document.getElementById('retry-btn');
      const feedback = document.getElementById('feedback');
      const loginScreen = document.getElementById('login-screen');
      const endScreen = document.getElementById('end-screen');
      const gameHeader = document.getElementById('game-header');
      const headerPlayerName = document.getElementById('header-player-name');
      const headerScore = document.getElementById('header-score');
      const finalScoreEl = document.getElementById('final-score');
      const playerNameEl = document.getElementById('player-name-display');
      const leaderboardList = document.getElementById('leaderboard-list');
      const startLeaderboardList = document.getElementById('start-leaderboard-list');
      const replayBtn = document.getElementById('replay-btn');
      const newPlayerBtn = document.getElementById('new-player-btn');
      const clearDataBtn = document.getElementById('clear-data-btn');
      const nameError = document.getElementById('name-error');
      
      let questions = window.interactiveData || [];
      questions.sort((a, b) => a.timestamp - b.timestamp);
      
      let activeQuestion = null;
      let handledQuestions = new Set();
      let score = 0;
      let playerName = "";
      
      // SCORM / Export Type Logic
      const exportType = 'html5';
      const isScorm12 = exportType === 'scorm12';
      const isScorm2004 = exportType === 'scorm2004';
      let scorm = null;
      let scormVersion = '';

      // Login Logic
      renderLeaderboard(startLeaderboardList);

      document.getElementById('start-game-btn').onclick = () => {
          const input = document.getElementById('player-name-input');
          const name = input.value.trim();
          
          if (name) {
              if (isNameTaken(name)) {
                  nameError.style.display = 'block';
                  nameError.textContent = 'Tên này đã tồn tại. Vui lòng chọn tên khác.';
                  return;
              }
              
              nameError.style.display = 'none';
              playerName = name;
              loginScreen.style.display = 'none';
              
              // Update Header
              gameHeader.style.display = 'flex';
              headerPlayerName.textContent = playerName;
              headerScore.textContent = score;
              
              video.play();
              
              if (scorm) {
                  if (isScorm2004) {
                      scorm.SetValue("cmi.learner_name", playerName);
                  } else {
                      scorm.LMSSetValue("cmi.core.student_name", playerName);
                  }
              }
          }
      };

      function initScorm() {
        let api = null;
        let win = window;
        
        // Find API
        while (!api && win.parent && win.parent !== win) {
          win = win.parent;
          if (isScorm2004) {
             api = win.API_1484_11;
          } else if (isScorm12) {
             api = win.API || win.API_1484_11; // Fallback for 1.2 sometimes
          }
        }
        
        if (api) {
          scorm = api;
          if (isScorm2004) {
            scormVersion = '2004';
            scorm.Initialize("");
            scorm.SetValue("cmi.completion_status", "incomplete");
            scorm.SetValue("cmi.success_status", "unknown");
            scorm.Commit("");
          } else if (isScorm12) {
            scormVersion = '1.2';
            scorm.LMSInitialize("");
            scorm.LMSSetValue("cmi.core.lesson_status", "incomplete");
            scorm.LMSCommit("");
          }
        }
      }

      if (isScorm12 || isScorm2004) {
        initScorm();
      }

      video.addEventListener('timeupdate', () => {
        const currentTime = video.currentTime;
        
        const upcomingQuestion = questions.find(q => 
          Math.abs(q.timestamp - currentTime) < 0.5 && 
          !handledQuestions.has(q.id)
        );

        if (upcomingQuestion) {
          video.pause();
          showQuestion(upcomingQuestion);
          handledQuestions.add(upcomingQuestion.id);
        }

        if (video.duration > 0 && currentTime >= video.duration - 0.5) {
             showEndScreen();
             if (scorm) {
                const scaledScore = Math.min(score / (questions.reduce((acc, q) => acc + (q.points || 10), 0) || 1), 1);
                
                if (scormVersion === '2004') {
                    scorm.SetValue("cmi.score.raw", score);
                    scorm.SetValue("cmi.score.scaled", scaledScore);
                    scorm.SetValue("cmi.completion_status", "completed");
                    scorm.SetValue("cmi.success_status", "passed");
                    scorm.SetValue("cmi.exit", "normal");
                    scorm.Commit("");
                    scorm.Terminate("");
                } else {
                    scorm.LMSSetValue("cmi.core.score.raw", score);
                    scorm.LMSSetValue("cmi.core.lesson_status", "completed");
                    scorm.LMSCommit("");
                    scorm.LMSFinish("");
                }
             }
        }
      });

      function showEndScreen() {
          endScreen.style.display = 'flex';
          gameHeader.style.display = 'none';
          finalScoreEl.textContent = score;
          playerNameEl.textContent = playerName;
          
          saveScore(playerName, score);
          renderLeaderboard(leaderboardList);
      }
      
      function isNameTaken(name) {
          try {
              const saved = localStorage.getItem('interactiveVideoLeaderboard_exported');
              const leaderboard = saved ? JSON.parse(saved) : [];
              return leaderboard.some(entry => entry.name.toLowerCase() === name.toLowerCase());
          } catch (e) {
              return false;
          }
      }
      
      function saveScore(name, score) {
          try {
              const saved = localStorage.getItem('interactiveVideoLeaderboard_exported');
              let leaderboard = saved ? JSON.parse(saved) : [];
              
              // Check if user already exists (shouldn't happen with validation, but safe to update)
              const existingIndex = leaderboard.findIndex(entry => entry.name.toLowerCase() === name.toLowerCase());
              
              if (existingIndex >= 0) {
                  // Update score if higher
                  if (score > leaderboard[existingIndex].score) {
                      leaderboard[existingIndex].score = score;
                      leaderboard[existingIndex].date = new Date().toISOString();
                  }
              } else {
                  leaderboard.push({
                      name: name,
                      score: score,
                      date: new Date().toISOString()
                  });
              }
              
              // Sort by score desc
              leaderboard.sort((a, b) => b.score - a.score);
              
              // Keep top 10 for storage, display top 5
              leaderboard = leaderboard.slice(0, 10);
              
              localStorage.setItem('interactiveVideoLeaderboard_exported', JSON.stringify(leaderboard));
          } catch (e) {
              console.error("Failed to save leaderboard", e);
          }
      }
      
      function renderLeaderboard(container) {
          if (!container) return;
          try {
              const saved = localStorage.getItem('interactiveVideoLeaderboard_exported');
              const leaderboard = saved ? JSON.parse(saved) : [];
              
              container.innerHTML = '';
              
              if (leaderboard.length === 0) {
                  container.innerHTML = '<li class="leaderboard-item" style="justify-content: center; color: #64748b;">Chưa có dữ liệu</li>';
                  return;
              }
              
              // Show top 5
              leaderboard.slice(0, 5).forEach((entry, index) => {
                  const li = document.createElement('li');
                  li.className = 'leaderboard-item';
                  li.innerHTML = `
                      <span>#${index + 1} ${entry.name}</span>
                      <span>${entry.score} pts</span>
                  `;
                  container.appendChild(li);
              });
          } catch (e) {
              console.error("Failed to render leaderboard", e);
          }
      }
      
      if (clearDataBtn) {
          clearDataBtn.onclick = () => {
              if (confirm("Bạn có chắc chắn muốn xóa toàn bộ dữ liệu bảng xếp hạng của lớp này không?")) {
                  localStorage.removeItem('interactiveVideoLeaderboard_exported');
                  renderLeaderboard(startLeaderboardList);
              }
          };
      }
      
      replayBtn.onclick = () => {
          resetGame();
          loginScreen.style.display = 'none';
          gameHeader.style.display = 'flex';
          video.play();
      };
      
      newPlayerBtn.onclick = () => {
          resetGame();
          playerName = "";
          document.getElementById('player-name-input').value = "";
          loginScreen.style.display = 'flex';
      };
      
      function resetGame() {
          score = 0;
          handledQuestions.clear();
          activeQuestion = null;
          video.currentTime = 0;
          endScreen.style.display = 'none';
          headerScore.textContent = '0';
      }

      function showQuestion(q) {
        activeQuestion = q;
        
        let questionHtml = '';
        if (q.content) {
            if (q.content.text) {
                questionHtml += '<div>' + q.content.text + ' (' + (q.points || 10) + ' pts)</div>';
            }
            if (q.content.imageUrl) {
                questionHtml += '<img src="' + q.content.imageUrl + '" style="max-width: 100%; max-height: 150px; border-radius: 8px; margin-top: 10px; object-fit: contain;" />';
            }
            if (q.content.audioUrl) {
                questionHtml += '<audio controls src="' + q.content.audioUrl + '" style="margin-top: 10px; width: 100%; height: 36px;" class="seq-audio"></audio>';
            }
        } else {
            questionHtml = q.text + " (" + (q.points || 10) + " pts)";
        }
        
        questionText.innerHTML = questionHtml;
        optionsContainer.innerHTML = '';
        feedback.textContent = '';
        continueBtn.style.display = 'none';
        retryBtn.style.display = 'none';
        
        if (q.type === 'multiple-choice') {
            q.options.forEach((opt, index) => {
              const btn = document.createElement('button');
              btn.className = 'option-btn';
              
              let optHtml = '';
              if (typeof opt === 'object' && opt !== null) {
                  if (opt.text) optHtml += '<div style="margin-bottom: 4px;">' + opt.text + '</div>';
                  if (opt.imageUrl) optHtml += '<img src="' + opt.imageUrl + '" style="max-width: 100%; max-height: 80px; border-radius: 4px; margin-top: 4px; object-fit: contain;" />';
                  if (opt.audioUrl) optHtml += '<audio controls src="' + opt.audioUrl + '" style="margin-top: 4px; width: 100%; height: 30px;" class="seq-audio"></audio>';
              } else {
                  optHtml = opt;
              }
              
              btn.innerHTML = optHtml;
              btn.onclick = (e) => {
                  if (e.target.tagName.toLowerCase() === 'audio') return;
                  handleAnswer(index === q.correctAnswerIndex, q.points || 10, btn);
              };
              optionsContainer.appendChild(btn);
            });
        } else if (q.type === 'true-false') {
            const container = document.createElement('div');
            container.className = 'tf-container';
            
            const trueBtn = document.createElement('button');
            trueBtn.className = 'tf-btn';
            trueBtn.textContent = 'Đúng';
            trueBtn.onclick = () => handleAnswer(q.correctAnswer === true, q.points || 10, trueBtn);
            
            const falseBtn = document.createElement('button');
            falseBtn.className = 'tf-btn';
            falseBtn.textContent = 'Sai';
            falseBtn.onclick = () => handleAnswer(q.correctAnswer === false, q.points || 10, falseBtn);
            
            container.appendChild(trueBtn);
            container.appendChild(falseBtn);
            optionsContainer.appendChild(container);
        } else if (q.type === 'short-answer') {
            const container = document.createElement('div');
            container.className = 'sa-container';
            
            const input = document.createElement('input');
            input.className = 'sa-input';
            input.placeholder = 'Nhập câu trả lời của bạn ở đây...';
            
            const submitBtn = document.createElement('button');
            submitBtn.className = 'sa-submit';
            submitBtn.textContent = 'Nộp bài';
            submitBtn.onclick = () => {
                const isCorrect = input.value.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                handleAnswer(isCorrect, q.points || 10, submitBtn);
                input.disabled = true;
                submitBtn.disabled = true;
            };
            
            container.appendChild(input);
            container.appendChild(submitBtn);
            optionsContainer.appendChild(container);
        } else if (q.type === 'image-selection') {
            const grid = document.createElement('div');
            grid.className = 'image-grid';
            
            q.options.forEach((opt, index) => {
                const div = document.createElement('div');
                div.className = 'image-option';
                const img = document.createElement('img');
                img.src = opt;
                div.appendChild(img);
                
                div.onclick = () => {
                    const isCorrect = index === q.correctAnswerIndex;
                    if (isCorrect) div.classList.add('correct');
                    else div.classList.add('wrong');
                    
                    // Disable all
                    Array.from(grid.children).forEach((c) => {
                        c.onclick = null;
                        c.classList.add('disabled');
                        if (c !== div && Array.from(grid.children).indexOf(c) === q.correctAnswerIndex) {
                            c.classList.add('correct');
                        }
                    });
                    
                    handleGenericFeedback(isCorrect, q.points || 10);
                };
                grid.appendChild(div);
            });
            optionsContainer.appendChild(grid);
        }
        
        overlay.style.display = 'flex';
        
        // Sequential Audio Playback
        const audioElements = Array.from(overlay.querySelectorAll('.seq-audio'));
        if (audioElements.length > 0) {
            let currentAudioIndex = 0;
            const playNextAudio = () => {
                if (currentAudioIndex < audioElements.length && overlay.style.display !== 'none') {
                    const audio = audioElements[currentAudioIndex];
                    const playPromise = audio.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => console.log("Auto-play prevented", e));
                    }
                    audio.onended = () => {
                        currentAudioIndex++;
                        playNextAudio();
                    };
                }
            };
            playNextAudio();
        }
      }

      function handleAnswer(isCorrect, points, element) {
        // Stop all playing audios
        const audioElements = overlay.querySelectorAll('audio');
        audioElements.forEach(audio => {
            audio.pause();
            audio.currentTime = 0;
        });

        // Disable all buttons
        const buttons = optionsContainer.querySelectorAll('button');
        buttons.forEach(b => b.disabled = true);

        if (element) {
            if (isCorrect) {
                element.classList.add('correct');
            } else {
                element.classList.add('wrong');
            }
        }
        
        handleGenericFeedback(isCorrect, points);
      }

      function handleGenericFeedback(isCorrect, points) {
          if (isCorrect) {
              score += points;
              headerScore.textContent = score; // Update header score
              feedback.textContent = 'Chính xác! +' + points + ' điểm';
              feedback.style.color = '#10b981';
              continueBtn.style.display = 'inline-block';
          } else {
              feedback.textContent = 'Chưa chính xác.';
              feedback.style.color = '#ef4444';
              continueBtn.style.display = 'inline-block';
              
              // Show Retry button if incorrect
              if (activeQuestion) {
                  const rewindTime = activeQuestion.rewindSeconds || 10;
                  retryBtn.textContent = 'Xem lại & Thử lại (-' + rewindTime + 's)';
                  retryBtn.style.display = 'inline-block';
              }
          }
      }

      continueBtn.onclick = () => {
        overlay.style.display = 'none';
        video.play();
      };
      
      retryBtn.onclick = () => {
          if (activeQuestion) {
              const rewindTime = activeQuestion.rewindSeconds || 10;
              const newTime = Math.max(0, activeQuestion.timestamp - rewindTime);
              
              // Allow re-triggering this question
              handledQuestions.delete(activeQuestion.id);
              
              video.currentTime = newTime;
              overlay.style.display = 'none';
              video.play();
          }
      };
    });
  