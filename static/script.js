// Global state variables
let currentMode = 'prediction'; // 'prediction' or 'diagnosis'
let accuracyChart = null;

// On DOM load, fetch initialization data
document.addEventListener('DOMContentLoaded', () => {
    fetchModelMetrics();
    fetchDatasetSummary();
});

// Update value displays for range inputs (sliders)
function updateValDisplay(slider) {
    const displayId = `${slider.id}-val`;
    const display = document.getElementById(displayId);
    if (display) {
        if (slider.id === 'BMI') {
            display.textContent = parseFloat(slider.value).toFixed(1);
        } else if (slider.id === 'DiabetesPedigreeFunction') {
            display.textContent = parseFloat(slider.value).toFixed(3);
        } else {
            display.textContent = parseInt(slider.value);
        }
    }
}

// Toggle between Predict Risk and Diagnose Status
function setMode(mode) {
    currentMode = mode;
    
    // Toggle active state on buttons
    const predBtn = document.getElementById('mode-prediction');
    const diagBtn = document.getElementById('mode-diagnosis');
    
    if (mode === 'prediction') {
        predBtn.classList.add('active');
        diagBtn.classList.remove('active');
    } else {
        diagBtn.classList.add('active');
        predBtn.classList.remove('active');
    }
    
    // If results are already showing, re-run prediction to update format
    const resultsPanel = document.getElementById('results-panel');
    if (!resultsPanel.classList.contains('hidden')) {
        document.getElementById('prediction-form').requestSubmit();
    }
}

// Switch between Explorer tabs (Stats vs. Sample)
function switchTab(tabId) {
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    
    // Deactivate all tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // Show active tab
    document.getElementById(tabId).classList.add('active');
    
    // Activate clicked button
    const activeBtn = Array.from(document.querySelectorAll('.tab-btn')).find(btn => 
        btn.getAttribute('onclick').includes(tabId)
    );
    if (activeBtn) activeBtn.classList.add('active');
}

// Fetch performance metrics for the models
async function fetchModelMetrics() {
    try {
        const response = await fetch('/api/metrics');
        if (!response.ok) throw new Error('Failed to load metrics');
        
        const metrics = await response.json();
        
        // Populate Metrics Table
        const tbody = document.querySelector('#metrics-table tbody');
        tbody.innerHTML = '';
        
        const labels = [];
        const accuracies = [];
        const f1Scores = [];
        
        for (const [modelName, values] of Object.entries(metrics)) {
            labels.push(modelName);
            accuracies.push(values.accuracy * 100);
            f1Scores.push(values.f1_score * 100);
            
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-weight: 600; color: #ffffff;">${modelName}</td>
                <td><span style="color: #10b981; font-weight: 600;">${(values.accuracy * 100).toFixed(2)}%</span></td>
                <td>${(values.precision * 100).toFixed(2)}%</td>
                <td>${(values.recall * 100).toFixed(2)}%</td>
                <td>${(values.f1_score * 100).toFixed(2)}%</td>
                <td>${(values.roc_auc * 100).toFixed(2)}%</td>
            `;
            tbody.appendChild(row);
        }
        
        // Render Chart
        renderMetricsChart(labels, accuracies);
        
    } catch (err) {
        console.error(err);
        const tbody = document.querySelector('#metrics-table tbody');
        tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #ef4444;">Failed to fetch model metrics. Make sure the backend server is running.</td></tr>`;
    }
}

// Render Accuracy Comparison Chart
function renderMetricsChart(labels, dataAccuracies) {
    const ctx = document.getElementById('accuracyChart').getContext('2d');
    
    if (accuracyChart) {
        accuracyChart.destroy();
    }
    
    accuracyChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Test Accuracy (%)',
                data: dataAccuracies,
                backgroundColor: [
                    'rgba(139, 92, 246, 0.65)',  // Purple
                    'rgba(16, 185, 129, 0.65)',  // Teal
                    'rgba(245, 158, 11, 0.65)',  // Orange
                    'rgba(244, 63, 94, 0.65)'    // Rose
                ],
                borderColor: [
                    '#8b5cf6',
                    '#10b981',
                    '#f59e0b',
                    '#f43f5e'
                ],
                borderWidth: 1.5,
                borderRadius: 6,
                barThickness: 32
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    backgroundColor: 'rgba(15, 15, 27, 0.95)',
                    titleColor: '#ffffff',
                    bodyColor: '#e2e8f0',
                    borderColor: 'rgba(255,255,255,0.08)',
                    borderWidth: 1,
                    padding: 12
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: {
                            family: 'Outfit',
                            size: 11
                        }
                    }
                },
                y: {
                    min: 50,
                    max: 100,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: {
                            family: 'Inter',
                            size: 11
                        },
                        callback: function(value) {
                            return value + "%";
                        }
                    }
                }
            }
        }
    });
}

// Fetch Dataset statistics & sample preview
async function fetchDatasetSummary() {
    try {
        const response = await fetch('/api/data-summary');
        if (!response.ok) throw new Error('Failed to load dataset summary');
        
        const data = await response.json();
        
        // Populate Stats Table
        const statsTbody = document.querySelector('#stats-table tbody');
        statsTbody.innerHTML = '';
        
        data.summary.forEach(stat => {
            const corrColor = stat.correlation > 0.3 ? '#f43f5e' : (stat.correlation > 0.1 ? '#f59e0b' : '#10b981');
            const row = document.createElement('tr');
            row.innerHTML = `
                <td style="font-weight:600; color:#fff;">${stat.feature}</td>
                <td>${stat.mean.toFixed(2)}</td>
                <td>${stat.std.toFixed(2)}</td>
                <td>${stat.min}</td>
                <td>${stat.max}</td>
                <td><span style="color:${corrColor}; font-weight:600;">+${stat.correlation.toFixed(3)}</span></td>
            `;
            statsTbody.appendChild(row);
        });
        
        // Populate Sample Table
        const sampleTbody = document.querySelector('#sample-table tbody');
        sampleTbody.innerHTML = '';
        
        data.preview.forEach(row => {
            const tr = document.createElement('tr');
            const outcomeClass = row.Outcome === 1 ? 'color:#f43f5e; font-weight:600;' : 'color:#10b981;';
            tr.innerHTML = `
                <td>${row.Pregnancies}</td>
                <td>${row.Glucose}</td>
                <td>${row.BloodPressure}</td>
                <td>${row.SkinThickness}</td>
                <td>${row.Insulin}</td>
                <td>${row.BMI.toFixed(1)}</td>
                <td>${row.DiabetesPedigreeFunction.toFixed(3)}</td>
                <td>${row.Age}</td>
                <td><span style="${outcomeClass}">${row.Outcome === 1 ? 'Positive' : 'Negative'}</span></td>
            `;
            sampleTbody.appendChild(tr);
        });
        
    } catch (err) {
        console.error(err);
    }
}

// Handle Form Submission for Diabetes Risk/Diagnosis
async function handleFormSubmit(event) {
    event.preventDefault();
    
    // Grab input values
    const model = document.getElementById('model-select').value;
    const pregnancies = parseFloat(document.getElementById('Pregnancies').value);
    const glucose = parseFloat(document.getElementById('Glucose').value);
    const bp = parseFloat(document.getElementById('BloodPressure').value);
    const skin = parseFloat(document.getElementById('SkinThickness').value);
    const insulin = parseFloat(document.getElementById('Insulin').value);
    const bmi = parseFloat(document.getElementById('BMI').value);
    const pedigree = parseFloat(document.getElementById('DiabetesPedigreeFunction').value);
    const age = parseFloat(document.getElementById('Age').value);
    
    // Show spinner on button
    const submitBtn = document.querySelector('.submit-btn');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnIcon = submitBtn.querySelector('i');
    
    btnText.textContent = "Processing Analytical Models...";
    btnIcon.className = "fa-solid fa-circle-notch fa-spin";
    submitBtn.disabled = true;
    
    try {
        const response = await fetch('/api/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                Pregnancies: pregnancies,
                Glucose: glucose,
                BloodPressure: bp,
                SkinThickness: skin,
                Insulin: insulin,
                BMI: bmi,
                DiabetesPedigreeFunction: pedigree,
                Age: age,
                model: model,
                mode: currentMode
            })
        });
        
        if (!response.ok) throw new Error("Server error during prediction");
        
        const result = await response.json();
        
        // Show results panel
        const resultsPanel = document.getElementById('results-panel');
        resultsPanel.classList.remove('hidden');
        
        // Scroll results panel into view on mobile
        resultsPanel.scrollIntoView({ behavior: 'smooth' });
        
        // Update display elements based on mode
        const riskRingContainer = document.getElementById('risk-ring-container');
        const diagnosisBadge = document.getElementById('diagnosis-badge');
        const statusTitle = document.getElementById('result-status-title');
        const detailsText = document.getElementById('result-details-text');
        
        if (currentMode === 'prediction') {
            // Setup circular progress visualizer
            riskRingContainer.classList.remove('hidden');
            diagnosisBadge.classList.add('hidden');
            
            const prob = result.probability;
            const percentageText = (prob * 100).toFixed(0) + "%";
            document.getElementById('risk-percentage').textContent = percentageText;
            
            // Set circle progress offset (circumference of r=50 circle is 2*pi*50 = 314.159)
            const circle = document.getElementById('risk-progress-circle');
            const circumference = 314.159;
            const offset = circumference - (prob * circumference);
            circle.style.strokeDashoffset = offset;
            circle.style.stroke = result.badge_color;
            
            // Set text descriptions
            statusTitle.textContent = result.risk_level;
            statusTitle.style.color = result.badge_color;
            detailsText.textContent = result.details;
        } else {
            // Setup binary classification visualizer
            riskRingContainer.classList.add('hidden');
            diagnosisBadge.classList.remove('hidden');
            
            const badge = document.getElementById('diagnosis-badge');
            const txt = document.getElementById('diagnosis-text');
            const conf = document.getElementById('diagnosis-confidence');
            
            txt.textContent = result.label;
            txt.style.borderColor = result.badge_color;
            txt.style.background = `${result.badge_color}22`; // 22 is opacity hex
            txt.style.color = result.badge_color;
            conf.textContent = (result.confidence * 100).toFixed(1) + "%";
            
            statusTitle.textContent = `Diagnosis: ${result.label}`;
            statusTitle.style.color = result.badge_color;
            detailsText.textContent = result.details;
        }
        
        // Build Explainable AI (XAI) cards
        const xaiContainer = document.getElementById('xai-container');
        xaiContainer.innerHTML = '';
        
        for (const [key, value] of Object.entries(result.contributions)) {
            const card = document.createElement('div');
            card.className = 'xai-card';
            
            const isHigh = value > 0;
            const statusClass = isHigh ? 'high' : 'low';
            const statusText = isHigh ? `+${value.toFixed(1)} SD` : `${value.toFixed(1)} SD`;
            const labelText = isHigh ? 'Elevated' : 'Normal/Low';
            
            // Friendly short names for visual labels
            let displayName = key;
            if (key === 'DiabetesPedigreeFunction') displayName = 'Pedigree';
            else if (key === 'BloodPressure') displayName = 'Blood Press.';
            else if (key === 'SkinThickness') displayName = 'Skin Thick.';
            
            card.innerHTML = `
                <span class="xai-card-title">${displayName}</span>
                <span class="xai-card-val" style="color: ${isHigh ? '#f43f5e' : '#10b981'};">${statusText}</span>
                <span class="xai-status ${statusClass}">${labelText}</span>
            `;
            xaiContainer.appendChild(card);
        }
        
        // Populate Advice List
        const adviceList = document.getElementById('advice-list');
        adviceList.innerHTML = '';
        
        result.advice.forEach(item => {
            const li = document.createElement('li');
            li.textContent = item;
            adviceList.appendChild(li);
        });
        
    } catch (err) {
        console.error(err);
        alert("An error occurred while compiling predictions. Please try again.");
    } finally {
        // Reset submit button state
        btnText.textContent = "Execute Diagnostic Prediction";
        btnIcon.className = "fa-solid fa-angles-right";
        submitBtn.disabled = false;
    }
}
