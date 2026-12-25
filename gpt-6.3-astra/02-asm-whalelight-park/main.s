// File mode never starts the application or touches an audio device.
.const
optStill: .asciz "--dump-stills"
optRaw: .asciz "--dump-raw"
optWav: .asciz "--dump-audio"
optTest: .asciz "--test"
optSmoke: .asciz "--smoke-bg"
usage: .asciz "dream_park [--test | --smoke-bg | --dump-stills DIR | --dump-raw FILE | --dump-audio FILE]"
fmt: .asciz "%s/%02d.png"
pngType: .asciz "public.png"
writeMode: .asciz "wb"
.p2align 2
keyframes: .long 0,194,551,944,1214,1370,1690,1840,2040,2220,2390,2634,2690,-1
.zerofill __DATA,__bss,filename,4096,4
.zerofill __DATA,__bss,bitmap,8,3
.text
.p2align 2
.macro option name,dest
 ldr x0,[x20,#8]
 A x1,\name
 bl _strcmp
 cbz w0,\dest
.endm
.globl _main
_main:
 stp x27,x28,[sp,#-16]!
 enter
 mov w19,w0
 mov x20,x1
 A x27,canvas
 A x28,state
 bl makeSines
 bl makeTrack
 bl makeBasis
 bl makeRoutes
 bl resetPark
 cmp w19,#1
 b.eq Lwindow
 option optTest,Ltest
 option optSmoke,Lsmoke
 cmp w19,#3
 b.ne Lusage
 ldr x21,[x20,#16]
 option optStill,Lstills
 option optRaw,Lraw
 option optWav,Lwave
Lusage:
 A x0,usage
 bl _puts
 mov w0,#2
 b Lreturn
Lsmoke:
 set SMOKE,1
 set MUTE,1
Lwindow:
 bl makeBitmap
 cbz x0,Lfail
 bl launch
 b Lreturn
Ltest:
 bl testPark
 b Lreturn
Lwave:
 mov x0,x21
 bl dumpAudio
 b Lreturn
Lstills:
 mov x0,x21
 mov w1,#493
 bl _mkdir
 bl makeBitmap
 cbz x0,Lfail
 A x22,keyframes
 mov w23,#1
 mov w24,#0
1:
 ldr w25,[x22],#4
 tbnz w25,#31,Lsuccess
2:
 cmp w24,w25
 b.ge 3f
 bl tick
 add w24,w24,#1
 b 2b
3:
 bl demoCamera
 bl render
 sub sp,sp,#16
 stp x21,x23,[sp]
 A x0,filename
 mov x1,#4096
 A x2,fmt
 bl _snprintf
 add sp,sp,#16
 cmp w0,#4096
 b.hs Lfail
 bl writePNG
 cbz w0,Lfail
 add w23,w23,#1
 b 1b
Lraw:
 mov w19,#1
 ldrb w0,[x21]
 cmp w0,#45
 b.ne 1f
 ldrb w0,[x21,#1]
 cbz w0,2f
1:
 mov x0,x21
 A x1,writeMode
 bl _fopen
 cbz x0,Lfail
 mov x21,x0
 bl _fileno
 mov w19,w0
2:
 mov w20,#LENGTH
3:
 bl demoCamera
 bl render
 // The high byte held the lighting mask. Publish opaque BGRA.
 mov x8,x27
 mov w9,#36000
 movi v4.4s,#0xff,lsl #24
5:
 ldp q0,q1,[x8]
 ldp q2,q3,[x8,#32]
 orr v0.16b,v0.16b,v4.16b
 orr v1.16b,v1.16b,v4.16b
 orr v2.16b,v2.16b,v4.16b
 orr v3.16b,v3.16b,v4.16b
 stp q0,q1,[x8],#32
 stp q2,q3,[x8],#32
 subs w9,w9,#1
 b.ne 5b
 mov x22,x27
 I w23,SIZE
4:
 mov w0,w19
 mov x1,x22
 mov w2,w23
 bl _write
 cmp x0,#0
 b.le Lfail
 add x22,x22,x0
 subs w23,w23,w0
 b.ne 4b
 bl tick
 subs w20,w20,#1
 b.ne 3b
 cmp w19,#1
 b.eq Lsuccess
 mov x0,x21
 bl _fclose
 cbnz w0,Lfail
Lsuccess:
 mov w0,#0
 b Lreturn
Lfail:
 mov w0,#1
Lreturn:
 ldp x19,x20,[sp,#16]
 ldp x21,x22,[sp,#32]
 ldp x23,x24,[sp,#48]
 ldp x25,x26,[sp,#64]
 ldp x29,x30,[sp],#80
 ldp x27,x28,[sp],#16
 ret

makeBitmap:
 enter
 adrp x0,_kCGColorSpaceSRGB@GOTPAGE
 ldr x0,[x0,_kCGColorSpaceSRGB@GOTPAGEOFF]
 ldr x0,[x0]
 bl _CGColorSpaceCreateWithName
 mov x19,x0
 mov x0,x27
 mov x1,#960
 mov x2,#600
 mov x3,#8
 mov x4,#3840
 mov x5,x19
 mov x6,#0x2006
 bl _CGBitmapContextCreate
 A x1,bitmap
 str x0,[x1]
 mov x0,x19
 bl _CGColorSpaceRelease
 A x0,bitmap
 ldr x0,[x0]
 leave

writePNG:
 enter
 A x0,filename
 bl _strlen
 mov x2,x0
 mov x0,#0
 A x1,filename
 mov w3,#0
 bl _CFURLCreateFromFileSystemRepresentation
 cbz x0,8f
 mov x19,x0
 mov x0,#0
 A x1,pngType
 I w2,0x08000100
 bl _CFStringCreateWithCString
 mov x20,x0
 mov x0,x19
 mov x1,x20
 mov x2,#1
 mov x3,#0
 bl _CGImageDestinationCreateWithURL
 cbz x0,8f
 mov x21,x0
 A x0,bitmap
 ldr x0,[x0]
 bl _CGBitmapContextCreateImage
 mov x22,x0
 mov x0,x21
 mov x1,x22
 mov x2,#0
 bl _CGImageDestinationAddImage
 mov x0,x21
 bl _CGImageDestinationFinalize
 mov w23,w0
 mov x0,x22
 bl _CGImageRelease
 mov x0,x21
 bl _CFRelease
 mov x0,x20
 bl _CFRelease
 mov x0,x19
 bl _CFRelease
 mov w0,w23
8: leave
