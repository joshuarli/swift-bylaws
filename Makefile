export BYLAWS_BUILD_PLUGIN_FROM_SOURCE := 1

.PHONY: lint test test-release clean

lint:
	swift run bylaws lint --skip-tests

test:
	swift test

test-release:
	mkdir -p .work/tmp
	set -eu; \
		smoke=$$(mktemp -d "$(CURDIR)/.work/tmp/bylaws-release.XXXXXX"); \
		trap 'rm -rf "$$smoke"' EXIT; \
		trap 'exit 129' HUP; \
		trap 'exit 130' INT; \
		trap 'exit 143' TERM; \
		tar -xJf "out/bylaws-$${TRIPLE:?required}.tar.xz" -C "$$smoke" bylaws; \
		version=$$(awk -F '"' '/^[[:space:]]*package static let current = "/ { print $$2 }' Sources/BylawsRunner/Project/BylawsVersion.swift); \
		test -n "$$version"; \
		TMPDIR="$$smoke" swift Scripts/test-release.swift "$$smoke/bylaws" "$$version"

clean:
	rm -rf .build
