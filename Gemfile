source "https://rubygems.org"

# GitHub Pages builds this site with its own gems and ignores this file; it is
# only used for local builds. Versions match https://pages.github.com/versions/
# for the parts this site uses. The github-pages gem is left out because it
# installs many unused dependencies.
gem "jekyll", "3.10.0"
gem "kramdown-parser-gfm", "1.1.0"
gem "rouge", "3.30.0"

group :jekyll_plugins do
  gem "jekyll-redirect-from", "0.16.0"
  gem "jekyll-sitemap", "1.4.0"
end

# Minimum versions with security fixes
gem "addressable", ">= 2.9.1"
gem "json", ">= 2.21.2"

# Ruby 3.0+ removed these from the default stdlib; required by Jekyll and its dependencies
gem "base64"
gem "bigdecimal"
gem "csv"
gem "logger"
gem "ostruct"

# Windows and JRuby do not include zoneinfo files, so bundle the tzinfo-data gem
# and associated library.
platforms :mingw, :x64_mingw, :mswin, :jruby do
  gem "tzinfo", "~> 1.2"
  gem "tzinfo-data"
end

# Performance-booster for watching directories on Windows
gem "wdm", "~> 0.1.1", platforms: [:mingw, :x64_mingw, :mswin]

# HTTP server
gem "webrick"
