import pandas as pd
import json
import os

# 📁 Load CSV file
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
df = pd.read_csv(os.path.join(BASE_DIR, "..", "data", "updated_data.csv"))

# 🧹 Rename columns (IMPORTANT)
df = df.rename(columns={
    "details": "description",
    "schemeCategory": "category"
})

# 🧹 Select only needed columns
columns_needed = [
    "scheme_name",
    "description",
    "benefits",
    "eligibility",
    "category",
    "tags"
]

df = df[columns_needed]

# 🧹 Handle missing values
df = df.fillna("")

# 🔥 Convert to JSON
data = df.to_dict(orient="records")

# 💾 Save JSON file
# Raw output; run add_state_type.py next to tag state/type -> schemes.json
with open(os.path.join(BASE_DIR, "..", "data", "schemes_raw.json"), "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print("✅ schemes_raw.json created. Next: python add_state_type.py")