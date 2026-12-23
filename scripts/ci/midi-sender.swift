// A virtual MIDI device for the Mac check (see check-midi.js). Every line of the input is one message: "144 18 1".
//   swiftc midi-sender.swift -o midi-sender && ./midi-sender "Device name"
import CoreMIDI
import Foundation

let name = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "NT Show test"
var client = MIDIClientRef()
var source = MIDIEndpointRef()
guard MIDIClientCreate(name as CFString, nil, nil, &client) == noErr, MIDISourceCreate(client, name as CFString, &source) == noErr else {
    fputs("Could not create a MIDI device\n", stderr)
    exit(1)
}

while let line = readLine() {
    let bytes = line.split(separator: " ").compactMap { UInt8($0) }
    if bytes.isEmpty { continue }

    var list = MIDIPacketList()
    let packet = MIDIPacketListInit(&list)
    _ = MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, packet, 0, bytes.count, bytes)
    MIDIReceived(source, &list)
}
