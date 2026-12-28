---
title: "Civic hacking Congress (part 1)"
date: 2022-10-26
modified:
description: "Building congressional pages with the new Library of Congress Congress.gov API."
author: Luke Fretwell
img: civic-hacking-header.png
img-feat: civic-hacking-feat.png
img-alt: "Classical building icon inside of HTML closing brackets."
img-caption: "Icons via OpenMoji"
img-link: https://openmoji.org/
category:
  - Civic hacking
  - Data
  - Open
feature: ""
---

*(This post is part of an ongoing series documenting adventures in father-son [civic hacking](/civichacking).)*

## README

In [October](https://blogs.loc.gov/law/2022/09/introducing-the-congress-gov-api/), the Library of Congress published a Congress.gov application programming interface. Using this API, we created House of Representatives, Senate and member profiles pages on [USA.GovFresh](https://usa.govfresh.com).

## Data

Data used for this project:

* [api.congress.gov](https://api.congress.gov/)
{: .gf-targets}

## Repo

Official repository:

* /[LibraryOfCongress](https://github.com/LibraryOfCongress)/[api.congress.gov](https://github.com/LibraryOfCongress/api.congress.gov) 

## Issues

Issues we submitted:

* [CORS error](https://github.com/LibraryOfCongress/api.congress.gov/issues/33)
* [Sponsored legislation API URL not correct?](https://github.com/LibraryOfCongress/api.congress.gov/issues/50)
* [Improve member photo quality](https://github.com/LibraryOfCongress/api.congress.gov/issues/53)
{: .gf-targets}

## Kudos

Big kudos to the Library of Congress for:

* Creating a public API.
* Creating a public repository.
* Openly and actively engaging with the public.

## Demo

Legislative page:

[![Legislative page](/assets/img/posts/legislative-usagovfresh.png)](https://usa.govfresh.com/government/legislative/)

House of Representative page:

[![House of Representative page](/assets/img/posts/house-usagovfresh.png)](https://usa.govfresh.com/government/legislative/house)

Senate page:

[![Senate page](/assets/img/posts/senate-usagovfresh.png)](https://usa.govfresh.com/government/legislative/senate)

Member profile page:

[![Member profile page](/assets/img/posts/profile-barbara-lee-usagovfresh.png)](https://usa.govfresh.com/government/legislative/house/?member=L000551)

## Feedback

Share your feedback on the [USA.GovFresh repo](https://github.com/govfresh/usa/).