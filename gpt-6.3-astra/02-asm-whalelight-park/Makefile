export MACOSX_DEPLOYMENT_TARGET = 11.0
FOUND := $(shell /usr/bin/xcrun --show-sdk-path)
SDK := $(or $(wildcard $(dir $(FOUND))MacOSX.sdk),$(FOUND))
VERSION := $(shell /usr/bin/xcrun --sdk "$(SDK)" --show-sdk-version)
FFMPEG ?= $(or $(wildcard $(HOME)/tools/bin/ffmpeg),ffmpeg)
dream_park: dream.o
	/usr/bin/ld -arch arm64 -platform_version macos 11.0 $(VERSION) -syslibroot "$(SDK)" -o $@ $< -framework AppKit -framework CoreGraphics -framework Foundation -framework AudioToolbox -framework CoreFoundation -framework ImageIO -lobjc -lSystem
dream.o: $(filter-out score.s,$(wildcard *.s)) theme.inc
	/usr/bin/as -arch arm64 -o $@ dream.s
.PHONY: clean check stills demo
check: dream_park
	./dream_park --test
	./dream_park --smoke-bg
stills: dream_park
	mkdir -p frames
	./dream_park --dump-stills frames
demo: dream_park
	mkdir -p demo
	./dream_park --dump-audio demo/astra_dream_park_22050.wav
	./dream_park --dump-raw - | "$(FFMPEG)" -loglevel warning -y -f rawvideo -pix_fmt bgra -s 960x600 -framerate 60 -i pipe:0 -i demo/astra_dream_park_22050.wav -vf scale=1920:1200:flags=neighbor:out_color_matrix=bt709 -colorspace bt709 -color_trc bt709 -color_primaries bt709 -pix_fmt yuv420p -c:v libx264 -preset veryfast -crf 13 -c:a aac -ar 44100 -b:a 160k -movflags +faststart demo/astra_dream_park_60fps.mp4
score: score.s basis.s base.s
	/usr/bin/as -arch arm64 -o score.o score.s
	/usr/bin/ld -arch arm64 -platform_version macos 11.0 $(VERSION) -syslibroot "$(SDK)" -o $@ score.o -lSystem
clean:
	rm -f dream.o dream_park score.o score
