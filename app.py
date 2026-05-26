import os
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request, render_template
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from sklearn.metrics import (
    accuracy_score,
    precision_score,
    recall_score,
    f1_score,
    roc_auc_score
)

app = Flask(__name__)

# Load and prepare data
base_dir = os.path.dirname(os.path.abspath(__file__))
csv_path = os.path.join(base_dir, 'diabetes.csv')

if not os.path.exists(csv_path):
    raise FileNotFoundError(f"Could not find the dataset at {csv_path}")

data = pd.read_csv(csv_path)

# Separate features and target
X = data.drop('Outcome', axis=1)
y = data['Outcome']

# Standard stats for explainable AI (XAI) feature comparison
data_stats = X.describe()

# Train test split
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# Train and cache models
models = {
    "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
    "Decision Tree": DecisionTreeClassifier(random_state=42),
    "Random Forest": RandomForestClassifier(n_estimators=100, random_state=42),
    "Support Vector Machine": SVC(probability=True, random_state=42)
}

model_metrics = {}
for name, model in models.items():
    model.fit(X_train, y_train)
    y_pred = model.predict(X_test)
    y_prob = model.predict_proba(X_test)[:, 1] if hasattr(model, "predict_proba") else y_pred
    
    # Calculate performance metrics
    model_metrics[name] = {
        "accuracy": float(accuracy_score(y_test, y_pred)),
        "precision": float(precision_score(y_test, y_pred, zero_division=0)),
        "recall": float(recall_score(y_test, y_pred, zero_division=0)),
        "f1_score": float(f1_score(y_test, y_pred, zero_division=0)),
        "roc_auc": float(roc_auc_score(y_test, y_prob))
    }

@app.route('/')
def home():
    return render_template('index.html')

@app.route('/api/metrics', methods=['GET'])
def get_metrics():
    return jsonify(model_metrics)

@app.route('/api/data-summary', methods=['GET'])
def get_data_summary():
    # Correlation with outcome
    correlation = data.corr()['Outcome'].drop('Outcome').to_dict()
    
    # Summary stats
    summary = []
    for col in X.columns:
        summary.append({
            "feature": col,
            "mean": float(data_stats.at['mean', col]),
            "std": float(data_stats.at['std', col]),
            "min": float(data_stats.at['min', col]),
            "max": float(data_stats.at['max', col]),
            "correlation": float(correlation.get(col, 0.0))
        })
    
    # Preview sample rows (first 10)
    preview = data.head(10).to_dict(orient='records')
    
    return jsonify({
        "summary": summary,
        "preview": preview,
        "total_records": len(data),
        "diabetic_count": int(y.sum()),
        "non_diabetic_count": int(len(y) - y.sum())
    })

@app.route('/api/predict', methods=['POST'])
def predict():
    try:
        req_data = request.get_json()
        
        # Extract features
        features = [
            float(req_data.get('Pregnancies', 0)),
            float(req_data.get('Glucose', 0)),
            float(req_data.get('BloodPressure', 0)),
            float(req_data.get('SkinThickness', 0)),
            float(req_data.get('Insulin', 0)),
            float(req_data.get('BMI', 0)),
            float(req_data.get('DiabetesPedigreeFunction', 0)),
            float(req_data.get('Age', 0))
        ]
        
        selected_model_name = req_data.get('model', 'Random Forest')
        mode = req_data.get('mode', 'prediction') # 'prediction' or 'diagnosis'
        
        if selected_model_name not in models:
            return jsonify({"error": "Selected model not supported"}), 400
            
        model = models[selected_model_name]
        
        # Reshape for prediction
        input_data = np.array([features])
        
        # Predict probability & class
        prob = float(model.predict_proba(input_data)[0][1])
        prediction_class = int(model.predict(input_data)[0])
        
        # Explainable AI: Calculate feature contribution relative to average
        contributions = {}
        features_keys = X.columns.tolist()
        for idx, key in enumerate(features_keys):
            mean_val = data_stats.at['mean', key]
            std_val = data_stats.at['std', key] if data_stats.at['std', key] > 0 else 1.0
            
            # Simple z-score indicating how far above/below average the user is
            z_score = (features[idx] - mean_val) / std_val
            contributions[key] = float(z_score)
            
        # Compile medical & lifestyle suggestions
        advice = []
        if features[1] > 140.0:
            advice.append("⚠️ Elevated glucose detected. We recommend reducing carbohydrate intake, avoiding refined sugars, and consulting a healthcare professional for an oral glucose tolerance test or HbA1c screening.")
        if features[5] > 25.0:
            advice.append("🏃 BMI is in the overweight/obese range. Regular aerobic exercise (at least 150 minutes per week) and a balanced calorie-controlled diet can significantly lower insulin resistance.")
        if features[2] > 80.0:
            advice.append("❤️ Diastolic blood pressure is elevated. Consider monitoring your blood pressure regularly, limiting sodium intake, managing stress levels, and maintaining cardiovascular health.")
        if features[7] > 45.0:
            advice.append("📅 Age is over 45. The risk of developing diabetes increases with age; periodic screening (at least once a year) is highly recommended.")
        if features[4] > 166.0:
            advice.append("🧪 High fasting or 2-hour serum insulin. This could indicate insulin resistance. Consider speaking to an endocrinologist.")
            
        if not advice:
            advice.append("✅ Health indicators appear to be within normal ranges. Maintain a balanced diet, stay physically active, and schedule regular annual health checkups.")

        # Structure response depending on prediction vs. diagnosis mode
        if mode == 'prediction':
            # Risk level categorization
            if prob < 0.3:
                risk_level = "Low Risk"
                badge_color = "#10b981" # Green
            elif prob < 0.7:
                risk_level = "Moderate Risk"
                badge_color = "#f59e0b" # Orange
            else:
                risk_level = "High Risk"
                badge_color = "#ef4444" # Red
                
            result = {
                "probability": prob,
                "risk_level": risk_level,
                "badge_color": badge_color,
                "advice": advice,
                "contributions": contributions,
                "details": f"Based on the {selected_model_name} model, there is a {prob*100:.1f}% estimated probability of developing diabetes."
            }
        else:
            # Diagnosis mode
            label = "Diabetic" if prediction_class == 1 else "Non-Diabetic"
            confidence = prob if prediction_class == 1 else (1.0 - prob)
            badge_color = "#ef4444" if prediction_class == 1 else "#10b981"
            
            result = {
                "class": prediction_class,
                "label": label,
                "confidence": confidence,
                "badge_color": badge_color,
                "advice": advice,
                "contributions": contributions,
                "details": f"The {selected_model_name} model classifies this patient as '{label}' with {confidence*100:.1f}% confidence."
            }
            
        return jsonify(result)
        
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    # Launch on port 5000
    app.run(debug=True, port=5000)
