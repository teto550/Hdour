#!/usr/bin/env bash
# بيتشغّل مرة واحدة من Google Cloud Shell بحساب صاحب المشاريع. بيسمح لـ GitHub Actions (من main بس، ومن الريبو بتاع كل مشروع بس)
# إنه ينشر قواعد Firestore، من غير أي مفتاح أو ملف سري. الصلاحية: Firebase Rules Admin بس، يعني مايقدرش يقرا البيانات.
# تشغيله تاني مافيهوش ضرر. عشان تلغي الصلاحية: امسح الحساب rules-publisher من IAM ← Service Accounts.
set -u
OWNER_ID=151435526
setup() { # project repo repo_id
  local P=$1 REPO=$2 RID=$3 SA="rules-publisher@$1.iam.gserviceaccount.com" NUM
  echo "=== $REPO ($P)"
  NUM=$(gcloud projects describe "$P" --format='value(projectNumber)') || { echo "FAIL $REPO"; return; }
  gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com firebaserules.googleapis.com --project "$P" --quiet || { echo "FAIL $REPO"; return; }
  gcloud iam service-accounts describe "$SA" --project "$P" >/dev/null 2>&1 || gcloud iam service-accounts create rules-publisher --display-name="Publishes Firestore rules from GitHub" --project "$P" --quiet
  gcloud iam workload-identity-pools describe github --location=global --project "$P" >/dev/null 2>&1 || gcloud iam workload-identity-pools create github --location=global --display-name="GitHub Actions" --project "$P" --quiet
  gcloud iam workload-identity-pools providers describe github --workload-identity-pool=github --location=global --project "$P" >/dev/null 2>&1 || gcloud iam workload-identity-pools providers create-oidc github \
    --workload-identity-pool=github --location=global --project "$P" --quiet \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
    --attribute-condition="assertion.repository_id == '$RID' && assertion.repository_owner_id == '$OWNER_ID' && assertion.ref == 'refs/heads/main'"
  local i; for i in 1 2 3 4 5; do # الحساب الجديد بياخد كام ثانية لحد ما يظهر
    gcloud projects add-iam-policy-binding "$P" --member="serviceAccount:$SA" --role=roles/firebaserules.admin --condition=None --quiet >/dev/null 2>&1 &&
    gcloud iam service-accounts add-iam-policy-binding "$SA" --project "$P" --role=roles/iam.workloadIdentityUser --quiet \
      --member="principalSet://iam.googleapis.com/projects/$NUM/locations/global/workloadIdentityPools/github/attribute.repository_id/$RID" >/dev/null 2>&1 && { echo "OK $REPO number=$NUM"; return; }
    sleep 6
  done
  echo "FAIL $REPO"
}
setup attends-39e5b teto550/stmina 1280235863
setup hdour-d66d8 teto550/hdour 1278001352
setup e3taty teto550/e3taty 1286357359
echo "=== خلص"
