from pathlib import Path
import hashlib

petition = Path("petition.txt").read_text().strip()
version = hashlib.sha256(petition.encode()).hexdigest()[:16]
states = "Andaman and Nicobar Islands|Andhra Pradesh|Arunachal Pradesh|Assam|Bihar|Chandigarh|Chhattisgarh|Dadra and Nagar Haveli and Daman and Diu|Delhi|Goa|Gujarat|Haryana|Himachal Pradesh|Jammu and Kashmir|Jharkhand|Karnataka|Kerala|Ladakh|Lakshadweep|Madhya Pradesh|Maharashtra|Manipur|Meghalaya|Mizoram|Nagaland|Odisha|Puducherry|Punjab|Rajasthan|Sikkim|Tamil Nadu|Telangana|Tripura|Uttar Pradesh|Uttarakhand|West Bengal".split(
    "|"
)
roles = "CLAT PG 2027 candidate|Law student|Law graduate|Advocate|Parent|Academician|Concerned citizen".split(
    "|"
)
fields = {
    "sources": "Title Date Publisher URL Category Status Checked",
    "campaign_updates": "Title Date Details",
    "disputes": "Number Set Subject Defect Excerpt Options Provisional Final Proposed Reasoning Statute Precedent URL Expert Status Remedy",
    "comparisons": "Judgment Passage Principle Discrepancy URL Observations",
    "history": "Year Highest Mean Median Appeared AIR10 AIR50 AIR100 AIR500 AIR1000 AIR2000 Institution Category Round Cutoff URL",
}
consent = "I have read the petition and voluntarily endorse its demands. I consent to my name and endorsement being included in the petition submitted to the stated authorities."
