D=/tmp/safecopy/wk; mkdir -p $D; for f in worker appbk vault playnews; do sed -E 's#"\./([a-z]+)\.js"#"./\1.mjs"#g' /home/user/aio/cloudflare-worker/$f.js > $D/$f.mjs; done
