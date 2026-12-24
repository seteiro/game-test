export MACOSX_DEPLOYMENT_TARGET = 11.0
SDK_AUTO := $(shell /usr/bin/xcrun --sdk macosx --show-sdk-path)
SDK ?= $(or $(wildcard $(dir $(SDK_AUTO))MacOSX.sdk),$(SDK_AUTO))
SDK_VERSION := $(shell /usr/bin/xcrun --sdk "$(SDK)" --show-sdk-version)
SRC := $(filter-out shared.s,$(wildcard *.s))
OBJ := $(SRC:.s=.o)
rct_asm: $(OBJ)
	/usr/bin/ld -arch arm64 -platform_version macos 11.0 $(SDK_VERSION) -syslibroot "$(SDK)" -o $@ $^ -framework AppKit -framework Foundation -framework CoreGraphics -framework AudioToolbox -lobjc -lSystem
%.o: %.s shared.s
	/usr/bin/as -arch arm64 -o $@ $<
.PHONY: clean frames
clean:
	rm -f *.o rct_asm
frames: rct_asm
	mkdir -p frames
	./rct_asm --dump-frames frames
	for file in frames/*.bmp; do /usr/bin/sips -s format png "$$file" --out "$${file%.bmp}.png" >/dev/null; done
