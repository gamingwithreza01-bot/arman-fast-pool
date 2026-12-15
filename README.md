# ArMan VPN — Free GitHub Fast Pool Auto-Checker (0 টাকা খরচ)

এই ছোট রিপোজিটরিটি প্রতি **১৫ মিনিটে** GitHub Actions-এর ফ্রি সার্ভারে অটোমেটিক হাজারখানেক প্রক্সি যাচাই করে `fast-pool.json` ফাইল আপডেট করে রাখবে। ফলে আপনার **ArMan VPN Chrome Extension** আর ১৬টা করে অপেক্ষা না করে **১ সেকেন্ডেই লাইভ সার্ভারে কানেক্ট** হতে পারবে।

---

## সেটআপ গাইড (মাত্র ৪টি ধাপ)

### ধাপ ১: GitHub-এ নতুন Public Repository খুলুন
1. [github.com/new](https://github.com/new) পেজে যান।
2. Repository name দিন যেমন: `arman-fast-pool`
3. অবশ্যই **Public** সিলেক্ট করুন (Public রিপোজিটরিতে GitHub Actions সম্পূর্ণ ফ্রি ও আনলিমিটেড)।
4. **Create repository** চাপুন।

### ধাপ ২: এই ফোল্ডারের ফাইলগুলো আপলোড করুন
এই প্যাকেজের ভেতরে থাকা ফাইলগুলো আপনার নতুন রিপোজিটরিতে পুশ বা আপলোড করুন:
* `.github/workflows/update-proxy-pool.yml`
* `scripts/check-proxies.mjs`
* `README.md`

*(নোট: `.github` ফোল্ডারটি থাকা খুবই জরুরি, না হলে অটো-চেকার চালু হবে না। Git দিয়ে পুশ করলে সহজেই `.github` ফোল্ডারসহ আপলোড হয়।)*

### ধাপ ৩: GitHub Actions চালু ও অনুমতি দিন
1. আপনার GitHub রিপোজিটরির **Settings → Actions → General** অপশনে যান।
2. একদম নিচে **Workflow permissions** সেকশনে **Read and write permissions** সিলেক্ট করে **Save** দিন।
3. এবার **Actions** ট্যাবে গিয়ে **ArMan VPN Fast Pool Auto-Checker** সিলেক্ট করে **Run workflow** বাটনে ক্লিক করুন।
4. প্রায় ৩০–৬০ সেকেন্ডের মধ্যে সবুজ টিক চিহ্ন (`✓`) দেখাবে এবং রিপোজিটরিতে `fast-pool.json` ফাইল তৈরি হয়ে যাবে!

### ধাপ ৪: এক্সটেনশনে লিংকটি বসান
আপনার GitHub রিপোজিটরির `fast-pool.json` ফাইলের **Raw URL** কপি করুন। সাধারণত লিংকটি দেখতে এমন হয়:

```text
https://raw.githubusercontent.com/YOUR_USERNAME/arman-fast-pool/main/fast-pool.json
```

এবার **ArMan VPN Chrome Extension → Settings (⚙️) → GitHub Fast Pool** ঘরে এই লিংকটি পেস্ট করে **Save & Sync Pool** চাপুন। ব্যাস! এখন থেকে প্রতি ১৫ মিনিটে আপনার পুল অটো আপডেট থাকবে।
